from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.models import Quiz, QuizAttempt, User, UserProgress
from app.schemas import QuestionFeedback, QuizAttemptRequest, QuizAttemptResponse, QuizOut
from app.security import get_optional_user
from app.services.feed_service import serialize_quiz

router = APIRouter(prefix="/api/quizzes", tags=["quizzes"])


@router.get("/{quiz_id}", response_model=QuizOut)
def get_quiz(quiz_id: str, db: Session = Depends(get_db)):
    quiz = db.query(Quiz).options(joinedload(Quiz.questions)).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")
    return serialize_quiz(quiz)


@router.post("/{quiz_id}/attempt", response_model=QuizAttemptResponse)
def submit_quiz_attempt(
    quiz_id: str,
    req: QuizAttemptRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).options(joinedload(Quiz.questions)).filter(Quiz.id == quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")

    questions = sorted(quiz.questions, key=lambda q: q.position)
    if not questions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quiz has no questions.")

    feedback = []
    correct_count = 0
    for q in questions:
        submitted = (req.answers.get(q.id) or "").strip()
        is_correct = submitted.lower() == q.correct_answer.strip().lower()
        if is_correct:
            correct_count += 1
        feedback.append(
            QuestionFeedback(
                question_id=q.id,
                prompt=q.prompt,
                submitted_answer=submitted,
                correct_answer=q.correct_answer,
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    total_count = len(questions)
    score = round((correct_count / total_count) * 100.0, 1)

    attempt_id = "guest-attempt"
    if current_user:
        attempt = QuizAttempt(
            user_id=current_user.id,
            quiz_id=quiz.id,
            answers=req.answers,
            score=score,
            correct_count=correct_count,
            total_count=total_count,
            response_time_ms=req.response_time_ms,
        )
        db.add(attempt)

        if quiz.concept_id:
            prog = (
                db.query(UserProgress)
                .filter(UserProgress.user_id == current_user.id, UserProgress.concept_id == quiz.concept_id)
                .first()
            )
            now = datetime.now(timezone.utc)
            if prog:
                prog.mastery_estimate = round((prog.mastery_estimate * 0.4) + (score * 0.6), 1)
                prog.last_assessed_at = now
            else:
                db.add(
                    UserProgress(
                        user_id=current_user.id,
                        concept_id=quiz.concept_id,
                        mastery_estimate=score,
                        last_assessed_at=now,
                    )
                )

        db.commit()
        db.refresh(attempt)
        attempt_id = attempt.id

    return QuizAttemptResponse(
        attempt_id=attempt_id,
        quiz_id=quiz.id,
        score=score,
        correct_count=correct_count,
        total_count=total_count,
        feedback=feedback,
    )
