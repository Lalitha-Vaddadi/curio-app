import json
from typing import Any, Dict, List, Optional
import httpx
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.models import Concept, ConceptRelation, Lesson, LessonConcept, Topic, User, UserNote
from app.schemas import TutorAskRequest, TutorAskResponse, TutorSuggestedLesson


def _gather_bounded_context(
    db: Session,
    req: TutorAskRequest,
    user: Optional[User],
) -> Dict[str, Any]:
    lesson: Optional[Lesson] = None
    concept: Optional[Concept] = None

    if req.lesson_id:
        lesson = (
            db.query(Lesson)
            .options(
                joinedload(Lesson.topic).joinedload(Topic.category),
                joinedload(Lesson.concept_links).joinedload(LessonConcept.concept),
                joinedload(Lesson.sources),
            )
            .filter(Lesson.id == req.lesson_id, Lesson.deleted_at.is_(None))
            .first()
        )

    if req.concept_id:
        concept = (
            db.query(Concept)
            .options(joinedload(Concept.topic).joinedload(Topic.category))
            .filter(Concept.id == req.concept_id)
            .first()
        )
    elif lesson and lesson.concept_links:
        concept = lesson.concept_links[0].concept

    related_concepts: List[Concept] = []
    if concept:
        rels = (
            db.query(ConceptRelation)
            .filter(
                or_(
                    ConceptRelation.source_concept_id == concept.id,
                    ConceptRelation.target_concept_id == concept.id,
                )
            )
            .limit(4)
            .all()
        )
        other_ids = [
            r.target_concept_id if r.source_concept_id == concept.id else r.source_concept_id for r in rels
        ]
        if other_ids:
            related_concepts = db.query(Concept).filter(Concept.id.in_(other_ids)).all()

    relevant_notes: List[str] = []
    if user:
        note_filters = []
        if lesson:
            note_filters.append(UserNote.lesson_id == lesson.id)
        if concept:
            note_filters.append(UserNote.concept_id == concept.id)
        if note_filters:
            notes = (
                db.query(UserNote)
                .filter(UserNote.user_id == user.id, UserNote.deleted_at.is_(None), or_(*note_filters))
                .order_by(UserNote.updated_at.desc())
                .limit(3)
                .all()
            )
            relevant_notes = [n.body for n in notes]

    # Suggest up to 2 related lessons already in the app
    suggested_query = db.query(Lesson).filter(Lesson.status == "published", Lesson.deleted_at.is_(None))
    if lesson:
        suggested_query = suggested_query.filter(Lesson.id != lesson.id)
    if lesson and lesson.topic_id:
        same_topic = suggested_query.filter(Lesson.topic_id == lesson.topic_id).limit(2).all()
    else:
        same_topic = []
    if len(same_topic) < 2:
        exclude_ids = [l.id for l in same_topic] + ([lesson.id] if lesson else [])
        extras = (
            db.query(Lesson)
            .filter(Lesson.status == "published", Lesson.deleted_at.is_(None), ~Lesson.id.in_(exclude_ids))
            .order_by(Lesson.save_count.desc())
            .limit(2 - len(same_topic))
            .all()
        )
        same_topic.extend(extras)

    return {
        "lesson": lesson,
        "concept": concept,
        "related_concepts": related_concepts,
        "relevant_notes": relevant_notes,
        "difficulty": user.difficulty_preference if user else (lesson.difficulty if lesson else "intermediate"),
        "suggested_lessons": [
            TutorSuggestedLesson(
                id=l.id,
                title=l.title,
                format=l.format,
                duration_seconds=l.duration_seconds,
            )
            for l in same_topic
        ],
    }


def _build_prompt(req: TutorAskRequest, ctx: Dict[str, Any]) -> str:
    lesson: Optional[Lesson] = ctx["lesson"]
    concept: Optional[Concept] = ctx["concept"]
    related: List[Concept] = ctx["related_concepts"]

    parts = [
        "You are a contextual AI study tutor inside a social learning app.",
        f"Learner difficulty preference: {ctx['difficulty']}.",
        "Rules:",
        "1. Distinguish strictly between facts supported by the provided lesson/sources and additional explanation/analogies.",
        "2. Do NOT invent citations or claim unsupported facts came from the lesson sources.",
        "3. Keep explanations crisp, clear, and encouraging.",
        "Return strict JSON with keys: answer (string), source_supported_points (array of strings), additional_explanation (string), practice_prompt (string or null).",
    ]
    if lesson:
        sources_txt = "; ".join(f"{s.source_title} ({s.attribution})" for s in lesson.sources) or "Creator original lesson"
        parts.append(
            f"\nCURRENT LESSON:\nTitle: {lesson.title}\nObjective: {lesson.learning_objective}\n"
            f"Summary: {lesson.description}\nContent: {lesson.body_markdown}\nSources: {sources_txt}"
        )
    if concept:
        parts.append(
            f"\nCURRENT CONCEPT:\nTitle: {concept.title}\nExplanation: {concept.explanation}\nKey takeaway: {concept.key_takeaway}"
        )
    if related:
        parts.append("\nRELATED CONCEPTS: " + ", ".join(c.title for c in related))
    if ctx["relevant_notes"]:
        parts.append("\nLEARNER'S RELEVANT NOTES:\n- " + "\n- ".join(ctx["relevant_notes"]))
    if req.wrong_answer:
        parts.append(f"\nLEARNER'S INCORRECT QUIZ ANSWER: {req.wrong_answer}")
    if req.history:
        hist_txt = "\n".join(f"{m.role.upper()}: {m.content}" for m in req.history[-6:])
        parts.append(f"\nRECENT CONVERSATION:\n{hist_txt}")

    parts.append(f"\nACTION: {req.action}\nUSER QUESTION: {req.question}")
    return "\n".join(parts)


def _fallback_tutor(req: TutorAskRequest, ctx: Dict[str, Any], context_summary: str) -> TutorAskResponse:
    lesson: Optional[Lesson] = ctx["lesson"]
    concept: Optional[Concept] = ctx["concept"]
    related: List[Concept] = ctx["related_concepts"]

    source_points: List[str] = []
    if lesson:
        if lesson.learning_objective:
            source_points.append(f"Learning objective: {lesson.learning_objective}")
        sentences = [s.strip() for s in lesson.body_markdown.replace("\n", " ").split(".") if len(s.strip()) > 20]
        source_points.extend([f"{s}." for s in sentences[:2]])
        if lesson.sources:
            source_points.append(f"Attributed source: {lesson.sources[0].source_title} ({lesson.sources[0].attribution}).")
    elif concept:
        source_points.append(concept.explanation)
        if concept.key_takeaway:
            source_points.append(f"Key takeaway: {concept.key_takeaway}")

    if not source_points:
        source_points.append("No specific lesson text was attached; responding with general foundational guidance.")

    topic_label = concept.title if concept else (lesson.title if lesson else "this topic")
    related_names = ", ".join(c.title for c in related[:2]) if related else "everyday cause-and-effect"

    if req.action == "simplify":
        answer = (
            f"In simple terms, **{topic_label}** comes down to one core idea: "
            f"{concept.key_takeaway if concept and concept.key_takeaway else (lesson.description if lesson else req.question)}"
        )
        additional = (
            f"Think of it like adjusting your zoom level—focus first on the single rule above before worrying about edge cases. "
            f"This also connects cleanly to {related_names}."
        )
        practice = f"Can you summarize {topic_label} in one sentence as if explaining to a friend?"
    elif req.action == "analogy":
        answer = f"Here is a concrete analogy for **{topic_label}**:"
        additional = (
            f"Imagine a busy train station where signals coordinate flow based on live demand rather than a fixed timetable. "
            f"Just like {topic_label}, small local adjustments ripple into the final outcome. "
            f"(Note: this analogy is a supplemental teaching aid, not part of the original cited source.)"
        )
        practice = f"Where does this analogy match {topic_label}, and where does it break down?"
    elif req.action == "define":
        answer = f"Key definition for **{topic_label}**: {concept.explanation if concept else (lesson.description if lesson else 'Core concept summary.')}"
        additional = (
            f"If you want to connect it further, look at how it relates to {related_names}."
        )
        practice = None
    elif req.action in ("check_understanding", "practice_question"):
        answer = f"Let's test your grasp of **{topic_label}** with a quick check:"
        additional = "Try answering in your own words without looking back at the lesson summary first—active retrieval strengthens recall."
        practice = (
            f"Suppose one key condition in {topic_label} doubled or disappeared. What would change in the outcome, and why?"
        )
    elif req.action == "explain_wrong_answer":
        wrong = req.wrong_answer or "that option"
        answer = (
            f"Good catch checking why **'{wrong}'** wasn't right for **{topic_label}**: "
            f"{concept.key_takeaway if concept and concept.key_takeaway else (lesson.learning_objective if lesson else '')}"
        )
        additional = (
            "Mistakes during active checks are useful signals—compare your chosen answer against the mechanism described in the lesson summary above."
        )
        practice = "Want to try explaining the correct mechanism in one short sentence?"
    else:
        # General contextual question
        q_lower = req.question.lower()
        base = concept.explanation if concept else (lesson.description if lesson else "")
        if "why" in q_lower and lesson and lesson.learning_objective:
            answer = f"Relating to your question about **{topic_label}**: {lesson.learning_objective} {base}"
        else:
            answer = f"Regarding **{topic_label}**: {base or 'Here is how the pieces fit together.'}"
        additional = (
            f"Beyond the lesson text itself, notice how {topic_label} links to {related_names}. "
            f"Ask for a simpler breakdown, an analogy, or a practice question anytime."
        )
        practice = f"Would you like a quick practice question on {topic_label}?"

    return TutorAskResponse(
        answer=answer.strip(),
        source_supported_points=source_points,
        additional_explanation=additional.strip(),
        practice_prompt=practice,
        suggested_lessons=ctx["suggested_lessons"],
        provider_used="grounded_fallback",
        context_summary=context_summary,
    )


async def _call_gemini(prompt: str, api_key: str, model: str) -> Optional[Dict[str, Any]]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.4},
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)


async def _call_openai(prompt: str, api_key: str, model: str) -> Optional[Dict[str, Any]]:
    url = "https://api.openai.com/v1/chat/completions"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {
        "model": model or "gpt-4o-mini",
        "messages": [{"role": "user", "content": prompt}],
        "response_format": {"type": "json_object"},
        "temperature": 0.4,
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        text = data["choices"][0]["message"]["content"]
        return json.loads(text)


async def ask_contextual_tutor(
    db: Session,
    req: TutorAskRequest,
    user: Optional[User],
) -> TutorAskResponse:
    settings = get_settings()
    ctx = _gather_bounded_context(db, req, user)
    lesson: Optional[Lesson] = ctx["lesson"]
    concept: Optional[Concept] = ctx["concept"]

    ctx_parts = []
    if lesson:
        ctx_parts.append(f"Lesson: {lesson.title}")
    if concept:
        ctx_parts.append(f"Concept: {concept.title}")
    context_summary = " • ".join(ctx_parts) if ctx_parts else "General study context"

    prompt = _build_prompt(req, ctx)

    parsed: Optional[Dict[str, Any]] = None
    provider_used = "grounded_fallback"

    try:
        if settings.ai_provider == "gemini" and settings.gemini_api_key:
            parsed = await _call_gemini(prompt, settings.gemini_api_key, settings.ai_model)
            provider_used = f"gemini:{settings.ai_model}"
        elif settings.ai_provider == "openai" and settings.openai_api_key:
            parsed = await _call_openai(prompt, settings.openai_api_key, settings.ai_model)
            provider_used = f"openai:{settings.ai_model}"
    except Exception:
        # Graceful degradation when AI services are unavailable or return invalid output
        parsed = None

    if not parsed or not isinstance(parsed, dict) or not parsed.get("answer"):
        return _fallback_tutor(req, ctx, context_summary)

    source_points = parsed.get("source_supported_points") or []
    if not isinstance(source_points, list):
        source_points = [str(source_points)]

    return TutorAskResponse(
        answer=str(parsed["answer"]),
        source_supported_points=[str(x) for x in source_points[:5]],
        additional_explanation=str(parsed.get("additional_explanation") or ""),
        practice_prompt=str(parsed["practice_prompt"]) if parsed.get("practice_prompt") else None,
        suggested_lessons=ctx["suggested_lessons"],
        provider_used=provider_used,
        context_summary=context_summary,
    )
