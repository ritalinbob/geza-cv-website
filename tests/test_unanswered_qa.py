"""Unit tests for the unanswered CV chatbot Q&A -> Hermes WhatsApp -> trilingual context pipeline."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "n8n"))

import apply_cv_answer  # noqa: E402
import process_unanswered_question  # noqa: E402


class TestUnansweredDetection(unittest.TestCase):
    def test_detects_en_de_hu_refusals(self):
        self.assertTrue(
            process_unanswered_question.is_unanswered_heuristic(
                "I do not have verified information on that in Géza's profile. Please reach out to Géza directly at ghorvath@gmail.com or on LinkedIn."
            )
        )
        self.assertTrue(
            process_unanswered_question.is_unanswered_heuristic(
                "Dazu liegen mir im verifizierten Profil von Géza keine Informationen vor. Bitte wenden Sie sich direkt per E-Mail an ghorvath@gmail.com."
            )
        )
        self.assertTrue(
            process_unanswered_question.is_unanswered_heuristic(
                "Erről nem áll rendelkezésre megerősített információ Géza szakmai profiljában."
            )
        )
        self.assertTrue(process_unanswered_question.is_unanswered_heuristic(""))

    def test_ignores_answered_responses(self):
        self.assertFalse(
            process_unanswered_question.is_unanswered_heuristic(
                "Géza Horváth has over 8 years of dedicated ServiceNow architecture and technical leadership experience."
            )
        )
        self.assertFalse(
            process_unanswered_question.is_unanswered_heuristic(
                "Géza verfügt über mehr als 8 Jahre Erfahrung in der ServiceNow-Architektur."
            )
        )


class TestQueueAndNotification(unittest.TestCase):
    def test_queue_assigns_ids_and_deduplicates(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            qfile = Path(tmpdir) / "unanswered_questions.json"
            with mock.patch.object(
                process_unanswered_question,
                "send_via_hermes_whatsapp",
                return_value=(True, "mock-sent"),
            ) as mock_send:
                res1 = process_unanswered_question.process_single(
                    question="What is Geza's notice period?",
                    answer="I do not have verified information on that in Géza's profile.",
                    language="en",
                    session_id="sess_1",
                    queue_path=qfile,
                    skip_llm=True,
                )
                self.assertEqual(res1["status"], "notified")
                self.assertEqual(res1["id"], "Q-001")
                self.assertEqual(mock_send.call_count, 1)

                # Same question with different punctuation/case should deduplicate
                res2 = process_unanswered_question.process_single(
                    question="what is geza's notice period",
                    answer="I do not have verified information on that in Géza's profile.",
                    language="en",
                    session_id="sess_2",
                    queue_path=qfile,
                    skip_llm=True,
                )
                self.assertEqual(res2["status"], "duplicate")
                self.assertEqual(res2["existingId"], "Q-001")
                self.assertEqual(mock_send.call_count, 1)


class TestTrilingualContextInsertion(unittest.TestCase):
    SAMPLE_COMBINED = (
        "# Geza Horvath — Verified Multi-Language CV & Context Dossier\n\n"
        "=== SECTION: EN ===\n"
        "### Frequently Asked Questions & Core Philosophy\n"
        "* **Location:** Vienna area.\n\n\n"
        "=== SECTION: DE ===\n"
        "### Häufig gestellte Fragen & Arbeitsphilosophie\n"
        "* **Standort:** Raum Wien.\n\n\n"
        "=== SECTION: HU ===\n"
        "### Gyakran Ismételt Kérdések & Alapfilozófia\n"
        "* **Helyszín:** Bécs környéke.\n"
    )

    TRILINGUAL = {
        "en": {
            "question": "What is Géza's notice period?",
            "answer": "Géza has a 3-month notice period and is available from March 1, 2027.",
        },
        "de": {
            "question": "Wie lang ist Gézas Kündigungsfrist?",
            "answer": "Géza hat eine Kündigungsfrist von 3 Monaten und ist ab dem 1. März 2027 verfügbar.",
        },
        "hu": {
            "question": "Mennyi Géza felmondási ideje?",
            "answer": "Géza felmondási ideje 3 hónap, és 2027. március 1-jétől elérhető.",
        },
    }

    def test_insert_into_combined_context_all_three_sections(self):
        updated = apply_cv_answer.insert_into_combined_context(self.SAMPLE_COMBINED, self.TRILINGUAL)

        en_part = updated.split("=== SECTION: DE ===")[0]
        de_part = updated.split("=== SECTION: DE ===")[1].split("=== SECTION: HU ===")[0]
        hu_part = updated.split("=== SECTION: HU ===")[1]

        self.assertIn("* **What is Géza's notice period?** Géza has a 3-month notice period", en_part)
        self.assertIn("* **Wie lang ist Gézas Kündigungsfrist?** Géza hat eine Kündigungsfrist", de_part)
        self.assertIn("* **Mennyi Géza felmondási ideje?** Géza felmondási ideje 3 hónap", hu_part)

        # Idempotent on second run
        updated_again = apply_cv_answer.insert_into_combined_context(updated, self.TRILINGUAL)
        self.assertEqual(updated, updated_again)

    def test_insert_into_standalone_de_and_hu(self):
        de_out = apply_cv_answer.insert_into_standalone_context("# DE CV\n", "de", self.TRILINGUAL["de"])
        self.assertIn("### Häufig gestellte Fragen (Ergänzungen)", de_out)
        self.assertIn("* **Wie lang ist Gézas Kündigungsfrist?**", de_out)

        hu_out = apply_cv_answer.insert_into_standalone_context("# HU CV\n", "hu", self.TRILINGUAL["hu"])
        self.assertIn("### Gyakran Ismételt Kérdések (Kiegészítések)", hu_out)
        self.assertIn("* **Mennyi Géza felmondási ideje?**", hu_out)

    def test_update_context_files_creates_backups_and_updates_mirrors(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            n8n_dir = root / "n8n-files"
            resume_dir = root / "resume-ai"
            backup_dir = resume_dir / "context_backups"
            n8n_dir.mkdir()
            resume_dir.mkdir()

            (n8n_dir / "geza-cv-context.md").write_text(self.SAMPLE_COMBINED, encoding="utf-8")
            (n8n_dir / "geza-cv-context.de.md").write_text("# DE\n", encoding="utf-8")
            (n8n_dir / "geza-cv-context.hu.md").write_text("# HU\n", encoding="utf-8")

            updated_files = apply_cv_answer.update_context_files(
                trilingual=self.TRILINGUAL,
                combined_paths=[n8n_dir / "geza-cv-context.md", resume_dir / "geza-cv-context.md"],
                standalone_de_paths=[n8n_dir / "geza-cv-context.de.md", resume_dir / "geza-cv-context.de.md"],
                standalone_hu_paths=[n8n_dir / "geza-cv-context.hu.md", resume_dir / "geza-cv-context.hu.md"],
                backup_dir=backup_dir,
            )
            self.assertEqual(len(updated_files), 6)
            self.assertTrue((resume_dir / "geza-cv-context.md").exists())
            self.assertGreaterEqual(len(list(backup_dir.glob("*.bak"))), 3)


class TestN8nWorkflowStructure(unittest.TestCase):
    def test_resume_chat_workflow_json_valid_and_wired(self):
        wf_path = REPO_ROOT / "n8n" / "resume-chat-workflow.json"
        wf = json.loads(wf_path.read_text(encoding="utf-8"))
        node_names = {n["name"] for n in wf["nodes"]}
        self.assertIn("Is Question Unanswered?", node_names)
        self.assertIn("Analyze & Notify via Hermes WhatsApp", node_names)

        format_targets = {c["node"] for c in wf["connections"]["Format Response"]["main"][0]}
        self.assertIn("Respond to Webhook", format_targets)
        self.assertIn("Persist Inquiry (JSONL)", format_targets)
        self.assertIn("Is Question Unanswered?", format_targets)

        if_true_targets = {c["node"] for c in wf["connections"]["Is Question Unanswered?"]["main"][0]}
        self.assertIn("Analyze & Notify via Hermes WhatsApp", if_true_targets)


class TestBatchReplyParsing(unittest.TestCase):
    def test_parses_multiple_replies_and_skip(self):
        msg = "Q-002: Born in 1986.\nQ-003: skip"
        parsed = apply_cv_answer.parse_batch_replies(msg)
        self.assertEqual(parsed, [("Q-002", "Born in 1986."), ("Q-003", "skip")])
        self.assertFalse(apply_cv_answer.is_skip_reply(parsed[0][1]))
        self.assertTrue(apply_cv_answer.is_skip_reply(parsed[1][1]))

    def test_parses_lowercase_and_short_id(self):
        parsed = apply_cv_answer.parse_batch_replies("q-2: My favorite food is goulash; q-3 - skip")
        self.assertEqual(parsed, [("Q-002", "My favorite food is goulash"), ("Q-003", "skip")])


if __name__ == "__main__":
    unittest.main()
