"""Development seed utility for the Social Learning App.

Run from backend/:
    python -m app.seed
"""

from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models import (
    Category,
    Collection,
    CollectionItem,
    Concept,
    ConceptRelation,
    Lesson,
    LessonAsset,
    LessonComment,
    LessonConcept,
    LessonSource,
    Question,
    Quiz,
    SavedItem,
    Topic,
    User,
    UserInterest,
)
from app.security import hash_password


def seed_database(db: Session, *, force_in_prod: bool = False) -> dict:
    settings = get_settings()
    if settings.app_env == "production" and not force_in_prod:
        raise RuntimeError("Refusing to run development seed in production environment.")

    existing_categories = db.query(Category).count()
    if existing_categories > 0:
        return {"status": "already_seeded", "categories": existing_categories}

    now = datetime.now(timezone.utc)

    # 1. Categories (configurable, expandable)
    categories_data = [
        ("science-universe", "Science and the Universe", "Physics, astrophysics, biology, and how nature works.", "Atom", 1),
        ("tech-innovation", "Technology and Innovation", "Computing, AI systems, cryptography, and engineering.", "Cpu", 2),
        ("psychology-behaviour", "Psychology and Human Behaviour", "Cognition, habits, memory, and decision-making.", "Brain", 3),
        ("history-culture", "History, Geography and Culture", "Civilizations, trade routes, and world geography.", "Compass", 4),
        ("economics-society", "Economics and Society", "Incentives, markets, public policy, and game theory.", "TrendingUp", 5),
        ("math-logic", "Mathematics and Logical Thinking", "Probability, paradoxes, geometry, and reasoning.", "Sigma", 6),
        ("arts-design", "Arts, Design and Architecture", "Typography, spatial form, color, and visual storytelling.", "Palette", 7),
    ]
    categories = {}
    for slug, name, desc, icon, order in categories_data:
        cat = Category(slug=slug, name=name, description=desc, icon_name=icon, display_order=order)
        db.add(cat)
        categories[slug] = cat
    db.flush()

    # 2. Topics
    topics_data = [
        ("astrophysics", "science-universe", "Astrophysics & Time", "Gravity, spacetime, and cosmic scales."),
        ("cellular-bio", "science-universe", "Cellular Biology", "Energy, genetics, and microscopic machinery."),
        ("distributed-ai", "tech-innovation", "AI & Computing", "Attention mechanisms, networks, and modern software."),
        ("cognitive-biases", "psychology-behaviour", "Memory & Cognition", "How attention, recall, and biases shape thought."),
        ("trade-networks", "history-culture", "Ancient Trade & Maps", "How ideas and goods crossed continents."),
        ("incentives-markets", "economics-society", "Incentives & Game Theory", "Strategic choices and unintended consequences."),
        ("probability-paradox", "math-logic", "Probability & Logic", "Counterintuitive odds and formal reasoning."),
        ("visual-systems", "arts-design", "Visual Hierarchy & Grids", "Typography, contrast, and architectural balance."),
    ]
    topics = {}
    for slug, cat_slug, name, desc in topics_data:
        t = Topic(category_id=categories[cat_slug].id, slug=slug, name=name, description=desc)
        db.add(t)
        topics[slug] = t
    db.flush()

    # 3. Concepts (reusable knowledge entities)
    concepts_data = [
        ("time-dilation", "astrophysics", "Gravitational Time Dilation", "Clocks tick slower deeper inside a gravitational well because mass curves spacetime.", "Stronger gravity slows the passage of proper time.", "intermediate"),
        ("event-horizon", "astrophysics", "Event Horizon", "The boundary around a black hole beyond which escape velocity exceeds the speed of light.", "Once crossed, no light or causal signal can return outward.", "beginner"),
        ("atp-synthase", "cellular-bio", "ATP Synthase", "A rotary molecular turbine inside mitochondria that uses a proton gradient to synthesize ATP.", "Cells power themselves with a literal nanoscale spinning motor.", "intermediate"),
        ("chemiosmosis", "cellular-bio", "Chemiosmosis", "The movement of ions across a semipermeable membrane down their electrochemical gradient to generate cellular energy.", "Proton flow drives chemical energy storage.", "intermediate"),
        ("self-attention", "distributed-ai", "Self-Attention Mechanism", "Allows every token in a sequence to weigh the relevance of every other token dynamically.", "Context is built by pairwise token relevance scores, not fixed windows.", "intermediate"),
        ("token-embeddings", "distributed-ai", "Token Embeddings", "Dense numerical vectors that map discrete words or subwords into continuous semantic space.", "Nearby vectors represent related meanings and syntactic roles.", "beginner"),
        ("spacing-effect", "cognitive-biases", "Spacing Effect", "Information is retained far longer when study sessions are spread out over increasing intervals rather than crammed.", "Effortful retrieval after partial forgetting strengthens memory traces.", "beginner"),
        ("retrieval-practice", "cognitive-biases", "Active Retrieval Practice", "Recalling information from memory strengthens neural pathways more effectively than passive re-reading.", "Testing yourself is a learning tool, not merely an evaluation tool.", "beginner"),
        ("silk-road-relay", "trade-networks", "Relay Trade Networks", "The Silk Road operated mainly as overlapping regional relays rather than single merchants traveling end-to-end.", "Ideas, paper, and spices diffused through interconnected hubs.", "beginner"),
        ("cobra-effect", "incentives-markets", "The Cobra Effect", "A perverse incentive where a reward intended to solve a problem accidentally motivates people to make the problem worse.", "Measure what people actually optimize for, not what you hoped they would do.", "beginner"),
        ("nash-equilibrium", "incentives-markets", "Nash Equilibrium", "A state in a strategic game where no player can improve their outcome by unilaterally changing their strategy.", "Stable outcomes need not be the best collective outcomes.", "intermediate"),
        ("bayes-theorem", "probability-paradox", "Bayes' Theorem", "A rule for updating the probability of a hypothesis as new evidence arrives, anchored by the prior base rate.", "New evidence shifts belief proportionally to its likelihood ratio.", "intermediate"),
        ("base-rate-neglect", "probability-paradox", "Base Rate Neglect", "Ignoring prior prevalence when interpreting a diagnostic test or dramatic statistic.", "Even accurate tests yield false positives when the condition is rare.", "beginner"),
        ("visual-hierarchy", "visual-systems", "Visual Hierarchy", "Arranging scale, contrast, and spacing so the reader's eye follows the intended order of importance.", "If everything screams for attention, nothing stands out.", "beginner"),
        ("swiss-grid", "visual-systems", "Modular Grid Systems", "Subdividing a layout into consistent columns and baselines to create rhythm, clarity, and effortless scanning.", "Constraints create visual calm and faster comprehension.", "beginner"),
    ]
    concepts = {}
    for slug, topic_slug, title, explanation, takeaway, diff in concepts_data:
        c = Concept(
            topic_id=topics[topic_slug].id,
            slug=slug,
            title=title,
            explanation=explanation,
            key_takeaway=takeaway,
            difficulty=diff,
        )
        db.add(c)
        concepts[slug] = c
    db.flush()

    # 4. Concept Relations (for Knowledge Map & related concept suggestions)
    relations_data = [
        ("time-dilation", "event-horizon", "related_to", 0.95, "editorial"),
        ("chemiosmosis", "atp-synthase", "applied_in", 0.94, "editorial"),
        ("token-embeddings", "self-attention", "prerequisite_for", 0.96, "editorial"),
        ("spacing-effect", "retrieval-practice", "related_to", 0.92, "editorial"),
        ("cobra-effect", "nash-equilibrium", "related_to", 0.85, "editorial"),
        ("bayes-theorem", "base-rate-neglect", "contrasts_with", 0.91, "editorial"),
        ("swiss-grid", "visual-hierarchy", "part_of", 0.93, "editorial"),
    ]
    for src, tgt, rel_type, conf, source in relations_data:
        db.add(
            ConceptRelation(
                source_concept_id=concepts[src].id,
                target_concept_id=concepts[tgt].id,
                relation_type=rel_type,
                confidence=conf,
                source=source,
            )
        )

    # 5. Users (Creators + Demo Learner)
    creators_data = [
        (
            "dr_elena",
            "elena@lumenfeed.dev",
            "Dr. Elena Vance",
            "Astrophysicist & visual science communicator making spacetime intuitive.",
            True,
            ["Astrophysics", "Physics", "Cosmology"],
        ),
        (
            "prof_arjun",
            "arjun@lumenfeed.dev",
            "Arjun Mehta",
            "ML researcher & systems educator breaking down AI architectures and math.",
            True,
            ["Artificial Intelligence", "Probability", "Computing"],
        ),
        (
            "claire_cognition",
            "claire@lumenfeed.dev",
            "Claire Lin",
            "Cognitive scientist exploring memory, attention, and behavioural economics.",
            True,
            ["Cognitive Science", "Economics", "Habit Design"],
        ),
        (
            "marco_studio",
            "marco@lumenfeed.dev",
            "Marco Bellini",
            "Editorial designer & historian tracing how maps, grids, and trade shaped culture.",
            True,
            ["Design Systems", "World History", "Typography"],
        ),
        (
            "maya_learner",
            "maya@lumenfeed.dev",
            "Maya Kapoor",
            "Curious builder learning physics, AI, and design 10 minutes a day.",
            False,
            ["AI", "Psychology", "Visual Design"],
        ),
    ]
    users = {}
    pw_hash = hash_password("demo1234")
    for username, email, display, bio, is_creator, areas in creators_data:
        u = User(
            username=username,
            email=email,
            email_verified=True,
            password_hash=pw_hash,
            display_name=display,
            bio=bio,
            avatar_url=f"https://api.dicebear.com/9.x/initials/svg?seed={username}",
            is_creator=is_creator,
            expertise_areas=areas,
            difficulty_preference="intermediate",
        )
        db.add(u)
        users[username] = u
    db.flush()

    # Demo learner interests
    for cat_slug in ["science-universe", "tech-innovation", "psychology-behaviour", "arts-design"]:
        db.add(UserInterest(user_id=users["maya_learner"].id, category_id=categories[cat_slug].id, preference_weight=1.0))

    # 6. Multi-format Educational Lessons
    lessons_seed = [
        {
            "key": "gps-relativity",
            "creator": "dr_elena",
            "topic": "astrophysics",
            "title": "Why GPS Satellites Would Drift 11 km a Day Without Einstein",
            "description": "Your phone's navigation depends directly on gravitational time dilation 20,200 km above Earth.",
            "objective": "Explain why clocks in orbit tick faster than clocks on Earth's surface.",
            "body": (
                "Every GPS satellite carries an atomic clock. Because satellites orbit high above Earth where gravity is weaker, "
                "general relativity predicts their clocks run **45 microseconds faster** per day than clocks on the ground.\n\n"
                "Meanwhile, their orbital speed causes special-relativity slow-down of **7 microseconds per day**. "
                "The net +38 microsecond daily offset seems tiny, yet light travels 300 meters per microsecond—meaning navigation "
                "errors would accumulate by roughly **11 kilometers every single day** if engineers didn't calibrate for curved spacetime."
            ),
            "format": "animated",
            "duration": 95,
            "difficulty": "beginner",
            "concepts": ["time-dilation"],
            "asset": {
                "type": "interactive_spec",
                "metadata": {
                    "kind": "time_dilation_slider",
                    "label": "Orbital Altitude vs. Clock Offset",
                    "frames": [
                        "Sea level: reference clock (0 us/day)",
                        "20,200 km GPS orbit: weaker gravity (+45 us/day) minus velocity (-7 us/day)",
                        "Net correction built into satellite hardware: +38 us/day",
                    ],
                },
            },
            "source": ("Relativity in the Global Positioning System", "https://livingreviews.org/relativity-gps", "Neil Ashby, Living Reviews in Relativity", "CC-BY-4.0"),
            "likes": 428,
            "saves": 162,
            "shares": 54,
            "quiz": {
                "title": "Check Your Intuition: GPS & Spacetime",
                "type": "two_question_mcq",
                "questions": [
                    (
                        "mcq",
                        "Why do GPS satellite clocks tick faster overall than clocks on Earth's surface?",
                        [
                            "Weaker gravity in orbit speeds them up more than orbital velocity slows them down",
                            "Solar wind accelerates atomic oscillations",
                            "Satellites use digital quartz rather than atomic oscillators",
                            "Earth's magnetic field slows surface clocks",
                        ],
                        "Weaker gravity in orbit speeds them up more than orbital velocity slows them down",
                        "General relativity adds ~45 us/day due to weaker gravity, outweighing the ~7 us/day slowdown from orbital speed.",
                    ),
                    (
                        "true_false",
                        "True or False: Without relativistic clock corrections, GPS accuracy would only drift by a few millimeters per year.",
                        ["True", "False"],
                        "False",
                        "A 38 microsecond daily drift translates to roughly 11 km of positioning error every single day.",
                    ),
                ],
            },
        },
        {
            "key": "attention-in-transformers",
            "creator": "prof_arjun",
            "topic": "distributed-ai",
            "title": "Self-Attention in 90 Seconds: How Words Vote on Context",
            "description": "See how Queries, Keys, and Values let an AI distinguish 'river bank' from 'bank account'.",
            "objective": "Understand how pairwise dot-product attention builds contextual meaning.",
            "body": (
                "Static word vectors give 'bank' the same embedding everywhere. Self-attention solves this by letting each token "
                "broadcast three projections: a **Query** (what am I looking for?), a **Key** (what do I offer?), and a **Value** (what meaning do I pass along?).\n\n"
                "When 'bank' compares its Query against 'river' or 'deposit', the highest dot-product wins attention weight, "
                "blending the neighboring Value vectors into a brand-new context-aware representation."
            ),
            "format": "diagram",
            "duration": 90,
            "difficulty": "intermediate",
            "concepts": ["self-attention", "token-embeddings"],
            "asset": {
                "type": "diagram_spec",
                "metadata": {
                    "nodes": ["The", "river", "bank", "flooded"],
                    "focus": "bank",
                    "weights": {"The": 0.08, "river": 0.61, "bank": 0.19, "flooded": 0.12},
                    "caption": "'bank' attends strongly to 'river' (0.61) to resolve ambiguity.",
                },
            },
            "source": ("Attention Is All You Need", "https://arxiv.org/abs/1706.03762", "Vaswani et al., 2017", "arXiv Open Access"),
            "likes": 612,
            "saves": 295,
            "shares": 89,
            "quiz": None,
        },
        {
            "key": "cobra-effect-lesson",
            "creator": "claire_cognition",
            "topic": "incentives-markets",
            "title": "The Cobra Effect: When Rewards Backfire",
            "description": "Why paying bounties for dead cobras once produced more cobras—and how this shows up in software metrics.",
            "objective": "Identify perverse incentives where optimizing a proxy metric worsens the real goal.",
            "body": (
                "When officials offered cash for every dead cobra brought in, enterprising citizens started breeding cobras in secret. "
                "Once the bounty ended, breeders released the worthless snakes—leaving more cobras than before.\n\n"
                "In modern organizations, rewarding lines of code written or tickets closed creates the exact same trap: people optimize the **measured proxy** rather than the **underlying outcome**."
            ),
            "format": "text_visual",
            "duration": 75,
            "difficulty": "beginner",
            "concepts": ["cobra-effect"],
            "asset": {
                "type": "diagram_spec",
                "metadata": {
                    "nodes": ["Goal: Fewer Cobras", "Metric: Paid per Skin", "Behavior: Cobra Breeding", "Outcome: More Cobras"],
                    "focus": "Behavior: Cobra Breeding",
                    "caption": "Goodhart's Law in action: when a measure becomes a target, it ceases to be a good measure.",
                },
            },
            "source": ("Perverse Incentives & Goodhart's Law", "https://en.wikipedia.org/wiki/Perverse_incentive", "Economic History Synthesis", "CC-BY-SA-4.0"),
            "likes": 519,
            "saves": 210,
            "shares": 103,
            "quiz": None,
        },
        {
            "key": "spacing-vs-cramming",
            "creator": "claire_cognition",
            "topic": "cognitive-biases",
            "title": "Why Forgetting a Little Helps You Remember Forever",
            "description": "The counterintuitive neuroscience behind spaced repetition and active recall.",
            "objective": "Apply the spacing effect instead of passive re-reading.",
            "body": (
                "Cramming feels productive because the material stays warm in working memory—creating an **illusion of fluency**. "
                "Wait until a memory begins to fade, then force yourself to retrieve it.\n\n"
                "That retrieval effort signals to your brain that the concept is worth consolidating, dramatically flattening the forgetting curve over weeks and months."
            ),
            "format": "short_video",
            "duration": 80,
            "difficulty": "beginner",
            "concepts": ["spacing-effect", "retrieval-practice"],
            "asset": {
                "type": "video_poster",
                "metadata": {
                    "scenes": [
                        {"time": "0:00", "caption": "Day 0: Cramming feels smooth, fades fast"},
                        {"time": "0:25", "caption": "Day 1: Retrieve right before forgetting"},
                        {"time": "0:55", "caption": "Day 7+: Long-term consolidation locks in"},
                    ],
                    "palette": "indigo",
                },
            },
            "source": ("Improving Students' Learning With Effective Learning Techniques", "https://journals.sagepub.com/doi/10.1177/1529100612453266", "Dunlosky et al., Psychological Science in the Public Interest", "Open Summary"),
            "likes": 740,
            "saves": 388,
            "shares": 141,
            "quiz": {
                "title": "Memory & Recall Check",
                "type": "two_question_mcq",
                "questions": [
                    (
                        "mcq",
                        "Why does re-reading highlighted notes often mislead learners?",
                        [
                            "It creates an illusion of fluency without practicing retrieval",
                            "Highlighting damages short-term visual memory",
                            "Reading takes longer than listening",
                            "Notes cannot represent visual concepts",
                        ],
                        "It creates an illusion of fluency without practicing retrieval",
                        "Recognizing text on a page is much easier than pulling an idea out of memory without cues.",
                    ),
                    (
                        "predict",
                        "If you review a concept right when recall feels slightly effortful, what happens to retention?",
                        [
                            "The memory trace strengthens and lasts longer",
                            "The memory is erased by interference",
                            "It only helps for 10 minutes",
                            "Nothing changes compared to cramming",
                        ],
                        "The memory trace strengthens and lasts longer",
                        "Desirable difficulty during retrieval triggers stronger long-term consolidation.",
                    ),
                ],
            },
        },
        {
            "key": "bayes-medical-test",
            "creator": "prof_arjun",
            "topic": "probability-paradox",
            "title": "99% Accurate Test, Yet Only 9% Chance You Have It?",
            "description": "Interact with Bayes' Theorem to see why rare conditions defeat intuition.",
            "objective": "Compute posterior probability using base rates instead of test accuracy alone.",
            "body": (
                "Suppose a condition affects **1 in 1,000** people, and a test has a **99% true-positive rate** and **1% false-positive rate**.\n\n"
                "Out of 1,000 people tested: 1 actually has the condition and tests positive. Among the 999 healthy people, 1% (about **10 people**) falsely test positive! "
                "So out of 11 positive tests, only 1 is real (~9%). Always anchor on the **base rate** first."
            ),
            "format": "interactive",
            "duration": 110,
            "difficulty": "intermediate",
            "concepts": ["bayes-theorem", "base-rate-neglect"],
            "asset": {
                "type": "interactive_spec",
                "metadata": {
                    "kind": "bayes_calculator",
                    "default_prevalence_per_1000": 1,
                    "default_sensitivity_pct": 99,
                    "default_false_positive_pct": 1,
                },
            },
            "source": ("Probability Theory: The Logic of Science", "https://bayes.wustl.edu/", "E.T. Jaynes (conceptual summary)", "Educational Adaptation"),
            "likes": 584,
            "saves": 312,
            "shares": 97,
            "quiz": None,
        },
        {
            "key": "atp-turbine",
            "creator": "dr_elena",
            "topic": "cellular-bio",
            "title": "The Spinning Molecular Turbine Inside Every Cell",
            "description": "Your mitochondria generate your body weight in ATP daily using a nanoscale rotary engine.",
            "objective": "Connect proton gradients across membranes to mechanical ATP synthesis.",
            "body": (
                "Inside your mitochondria, food breakdown pumps protons (H+) into a tight intermembrane space—like water held behind a dam.\n\n"
                "As protons rush back through **ATP synthase**, the flow literally spins a protein rotor at thousands of RPM, mechanically squeezing ADP and phosphate together into **ATP**, the cell's universal energy currency."
            ),
            "format": "animated",
            "duration": 85,
            "difficulty": "intermediate",
            "concepts": ["atp-synthase", "chemiosmosis"],
            "asset": {
                "type": "video_poster",
                "metadata": {
                    "scenes": [
                        {"time": "0:00", "caption": "Protons build electrochemical pressure across membrane"},
                        {"time": "0:28", "caption": "H+ flow turns the F0 rotor ring"},
                        {"time": "0:55", "caption": "Conformational squeeze creates ATP from ADP + Pi"},
                    ],
                    "palette": "emerald",
                },
            },
            "source": ("Molecular Biology of the Cell — Chemiosmotic Coupling", "https://www.ncbi.nlm.nih.gov/books/NBK21054/", "Alberts et al., NCBI Bookshelf", "Open Educational Resource"),
            "likes": 391,
            "saves": 175,
            "shares": 44,
            "quiz": None,
        },
        {
            "key": "swiss-grid-design",
            "creator": "marco_studio",
            "topic": "visual-systems",
            "title": "Why Swiss Grids Make Complex Information Feel Effortless",
            "description": "How 1950s poster designers invented the layout rules powering modern apps.",
            "objective": "Use modular grids and typographic contrast to create clear reading order.",
            "body": (
                "Good visual design isn't decoration—it's **cognitive ergonomics**. When Josef Muller-Brockmann formalized modular grids, "
                "he gave readers predictable anchor lines so the eye never hunts for where the next section starts.\n\n"
                "Pair a strict column grid with 2–3 clear typographic scale steps and generous whitespace, and dense technical material immediately feels calm."
            ),
            "format": "diagram",
            "duration": 70,
            "difficulty": "beginner",
            "concepts": ["swiss-grid", "visual-hierarchy"],
            "asset": {
                "type": "diagram_spec",
                "metadata": {
                    "nodes": ["1. Dominant Headline", "2. Scannable Metadata", "3. Modular Body Columns", "4. Calm Whitespace"],
                    "focus": "3. Modular Body Columns",
                    "caption": "Hierarchy guides attention before a single paragraph is read.",
                },
            },
            "source": ("Grid Systems in Graphic Design", "https://archive.org/details/GridSystemsInGraphicDesign", "Josef Muller-Brockmann (historical overview)", "Editorial Commentary"),
            "likes": 467,
            "saves": 240,
            "shares": 68,
            "quiz": {
                "title": "Visual Hierarchy Quick Check",
                "type": "two_question_mcq",
                "questions": [
                    (
                        "mcq",
                        "What is the primary role of a modular grid in editorial UI design?",
                        [
                            "Provide consistent spatial anchors that reduce cognitive friction",
                            "Force every card to have identical text length",
                            "Eliminate the need for typography",
                            "Hide secondary metadata",
                        ],
                        "Provide consistent spatial anchors that reduce cognitive friction",
                        "Predictable alignment lets readers scan structure effortlessly.",
                    ),
                    (
                        "true_false",
                        "True or False: Making every element bold and bright improves visual hierarchy.",
                        ["True", "False"],
                        "False",
                        "Hierarchy depends on contrast—when everything is emphasized, nothing stands out.",
                    ),
                ],
            },
        },
        {
            "key": "silk-road-audio",
            "creator": "marco_studio",
            "topic": "trade-networks",
            "title": "Listen: The Myth of the Single Silk Road Caravan",
            "description": "A 2-minute audio story on how relay cities turned regional trade into global cultural exchange.",
            "objective": "Explain how relay hubs enabled continental exchange without end-to-end journeys.",
            "body": (
                "Almost nobody walked from Xi'an to Rome. Instead, merchants operated in **regional relay loops**: Sogdian traders carried silk and paper to oasis hubs like Samarkand and Kashgar, "
                "where Persian and Mediterranean merchants traded glass, horses, and astronomical texts.\n\n"
                "Because ideas traveled alongside goods, mathematical zero, papermaking, and spices quietly remade societies thousands of miles apart."
            ),
            "format": "audio",
            "duration": 120,
            "difficulty": "beginner",
            "concepts": ["silk-road-relay"],
            "asset": {
                "type": "audio_transcript",
                "metadata": {
                    "waveform": [22, 48, 70, 54, 88, 63, 41, 79, 92, 60, 44, 68, 52, 30],
                    "chapters": [
                        {"time": "0:00", "label": "Not one road, but a mesh of oasis relays"},
                        {"time": "0:40", "label": "Samarkand & the Sogdian trading houses"},
                        {"time": "1:25", "label": "How papermaking and astronomy crossed Eurasia"},
                    ],
                },
            },
            "source": ("The Silk Road: A New History", "https://unesco.org/silkroad", "UNESCO Silk Roads Programme", "CC-BY-SA-3.0"),
            "likes": 315,
            "saves": 149,
            "shares": 37,
            "quiz": None,
        },
        {
            "key": "black-hole-horizon",
            "creator": "dr_elena",
            "topic": "astrophysics",
            "title": "What Actually Happens at an Event Horizon?",
            "description": "Separating science-fiction myths from what general relativity predicts at the point of no return.",
            "objective": "Distinguish local experience from a distant observer's view near an event horizon.",
            "body": (
                "An event horizon isn't a solid wall—at a supermassive black hole, you could cross it without immediately noticing anything unusual locally. "
                "Yet from the perspective of a distant observer, light from your clock becomes infinitely redshifted and appears to freeze.\n\n"
                "Inside the horizon, spacetime geometry tips so steeply that **moving forward in time inevitably means moving toward the center**."
            ),
            "format": "short_video",
            "duration": 100,
            "difficulty": "beginner",
            "concepts": ["event-horizon", "time-dilation"],
            "asset": {
                "type": "video_poster",
                "metadata": {
                    "scenes": [
                        {"time": "0:00", "caption": "Escape velocity reaches c at Schwarzschild radius"},
                        {"time": "0:35", "caption": "Distant observer sees falling clock slow & dim"},
                        {"time": "1:10", "caption": "Inside: radial direction becomes future-directed"},
                    ],
                    "palette": "violet",
                },
            },
            "source": ("Event Horizon & Schwarzschild Geometry", "https://science.nasa.gov/universe/black-holes/", "NASA Universe Exploration", "Public Domain"),
            "likes": 695,
            "saves": 284,
            "shares": 112,
            "quiz": None,
        },
        {
            "key": "nash-coffee-shops",
            "creator": "claire_cognition",
            "topic": "incentives-markets",
            "title": "Why Competing Coffee Shops Always Open Next Door to Each Other",
            "description": "Hotelling's game and Nash Equilibrium explain why rivals cluster on the exact same corner.",
            "objective": "Explain clustering behavior using best-response equilibrium logic.",
            "body": (
                "Imagine a 1-mile beach with customers spread evenly. The socially best spots for two ice-cream carts are at the 1/4 and 3/4 marks so nobody walks far.\n\n"
                "But if Cart A slides toward the center, it steals Cart B's beachgoers! Cart B responds by sliding next to Cart A—until both sit back-to-back at the 50% mark. "
                "That clustered state is a **Nash Equilibrium**: neither can move alone without losing customers."
            ),
            "format": "interactive",
            "duration": 95,
            "difficulty": "intermediate",
            "concepts": ["nash-equilibrium"],
            "asset": {
                "type": "interactive_spec",
                "metadata": {
                    "kind": "hotelling_beach",
                    "caption": "Both players converge to the center even though 25%/75% minimizes customer walking.",
                },
            },
            "source": ("Stability in Competition", "https://www.jstor.org/stable/2224214", "Harold Hotelling, Economic Journal (1929)", "Classic Economic Model"),
            "likes": 489,
            "saves": 203,
            "shares": 76,
            "quiz": None,
        },
    ]

    created_lessons = {}
    for idx, item in enumerate(lessons_seed):
        lesson = Lesson(
            creator_id=users[item["creator"]].id,
            topic_id=topics[item["topic"]].id,
            title=item["title"],
            description=item["description"],
            learning_objective=item["objective"],
            body_markdown=item["body"],
            format=item["format"],
            duration_seconds=item["duration"],
            difficulty=item["difficulty"],
            status="published",
            moderation_status="approved",
            like_count=item["likes"],
            save_count=item["saves"],
            share_count=item["shares"],
            view_count=item["likes"] * 18,
            comment_count=0,
            created_at=now - timedelta(hours=(len(lessons_seed) - idx) * 6),
        )
        db.add(lesson)
        db.flush()
        created_lessons[item["key"]] = lesson

        for c_idx, c_slug in enumerate(item["concepts"]):
            db.add(
                LessonConcept(
                    lesson_id=lesson.id,
                    concept_id=concepts[c_slug].id,
                    coverage_type="primary" if c_idx == 0 else "supporting",
                )
            )

        db.add(
            LessonAsset(
                lesson_id=lesson.id,
                asset_type=item["asset"]["type"],
                storage_uri="",
                asset_metadata=item["asset"]["metadata"],
            )
        )

        src_title, src_uri, src_attr, src_lic = item["source"]
        db.add(
            LessonSource(
                lesson_id=lesson.id,
                source_title=src_title,
                source_uri=src_uri,
                attribution=src_attr,
                license=src_lic,
            )
        )

        if item["quiz"]:
            q_obj = Quiz(
                lesson_id=lesson.id,
                concept_id=concepts[item["concepts"][0]].id,
                title=item["quiz"]["title"],
                quiz_type=item["quiz"]["type"],
            )
            db.add(q_obj)
            db.flush()
            for q_pos, (q_type, prompt, options, correct, expl) in enumerate(item["quiz"]["questions"]):
                db.add(
                    Question(
                        quiz_id=q_obj.id,
                        position=q_pos,
                        question_type=q_type,
                        prompt=prompt,
                        options=options,
                        correct_answer=correct,
                        explanation=expl,
                    )
                )

    # 7. Public Sample Collection by Creator (discoverable in Search & Creator Profile)
    saved_sample = SavedItem(
        user_id=users["prof_arjun"].id,
        lesson_id=created_lessons["attention-in-transformers"].id,
        takeaway="Queries, Keys, and Values build dynamic context across all tokens.",
    )
    saved_sample_2 = SavedItem(
        user_id=users["prof_arjun"].id,
        concept_id=concepts["bayes-theorem"].id,
        takeaway="Always multiply likelihood by the prior base rate before concluding.",
    )
    db.add_all([saved_sample, saved_sample_2])
    db.flush()

    public_col = Collection(
        user_id=users["prof_arjun"].id,
        name="Foundations of Machine Intelligence",
        description="Essential mental models behind attention mechanisms and Bayesian reasoning.",
        visibility="public",
    )
    db.add(public_col)
    db.flush()
    db.add_all(
        [
            CollectionItem(collection_id=public_col.id, saved_item_id=saved_sample.id, position=0),
            CollectionItem(collection_id=public_col.id, saved_item_id=saved_sample_2.id, position=1),
        ]
    )

    # 8. Sample comments
    gps_lesson = created_lessons["gps-relativity"]
    db.add(
        LessonComment(
            lesson_id=gps_lesson.id,
            user_id=users["maya_learner"].id,
            body="Wild that a few microseconds per day adds up to 11 km of drift!",
        )
    )
    gps_lesson.comment_count = 1

    db.commit()
    return {
        "status": "seeded",
        "categories": len(categories),
        "topics": len(topics),
        "concepts": len(concepts),
        "lessons": len(created_lessons),
        "users": len(users),
    }


def main() -> None:
    import sys

    force_prod = "--allow-initial-seed" in sys.argv
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        result = seed_database(db, force_in_prod=force_prod)
        print("Seed result:", result)
    finally:
        db.close()


if __name__ == "__main__":
    main()
