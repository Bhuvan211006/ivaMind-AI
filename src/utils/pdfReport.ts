import { jsPDF } from 'jspdf';
import type { SessionDetailPayload } from '../types/app';

export function exportEvaluationPdf(detail: SessionDetailPayload): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const maxWidth = 507;
  let y = 50;

  const ensureSpace = (needed: number) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 50;
    }
  };

  const addHeading = (text: string) => {
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(30, 41, 59);
    doc.text(text, margin, y);
    y += 18;
  };

  const addBody = (text: string, size = 10, color: [number, number, number] = [51, 65, 85]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    ensureSpace(lines.length * (size + 4) + 8);
    doc.text(lines, margin, y);
    y += lines.length * (size + 4) + 6;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text('VivaMind AI — Oral Examination Evaluation Report', margin, y);
  y += 20;

  addBody(
    `Subject: ${detail.subject?.name ?? 'Python Programming'}  |  Topic: ${detail.topic?.name ?? 'Topic'}  |  Mode: ${detail.session.mode.toUpperCase()}`,
    10,
    [71, 85, 105],
  );
  addBody(
    `Session #${detail.session.id}  |  Generated: ${new Date().toLocaleDateString()}  |  Live Assessment Record`,
    9,
    [100, 116, 139],
  );

  if (detail.evaluation) {
    const ev = detail.evaluation;
    addHeading('1. Assessment Scores');
    const effectiveTotal = ev.facultyOverrideScore ?? ev.totalScore;
    addBody(
      `Effective Score: ${effectiveTotal}/100${ev.facultyOverrideScore !== null ? ` (Faculty Override; AI Score: ${ev.totalScore}/100)` : ''}`,
      11,
      [15, 23, 42],
    );
    addBody(
      `Conceptual Understanding: ${ev.conceptualScore}/25  |  Logical Reasoning: ${ev.logicalScore}/25  |  Technical Accuracy: ${ev.technicalScore}/25  |  Problem-Solving: ${ev.problemSolvingScore}/25`,
    );

    addHeading('2. Evidence-Backed Rubric Breakdown');
    for (const item of ev.evidenceList) {
      addBody(`${item.criterion} (${item.score}/${item.maxScore})`, 10, [15, 23, 42]);
      addBody(`Evidence Quote: "${item.quote}"`, 9, [79, 70, 229]);
      addBody(`Justification: ${item.justification}`, 9);
    }
  }

  addHeading('3. Examination Transcript');
  for (const turn of detail.responses) {
    addBody(
      `Turn ${turn.turnIndex} [${turn.questionType} · ${turn.difficultyLevel}] Q: ${turn.questionText}`,
      10,
      [15, 23, 42],
    );
    addBody(`Student Response: ${turn.responseText}`, 9);
  }

  addHeading('4. Detected Misconceptions');
  if (detail.misconceptions.length === 0) {
    addBody('No conceptual misconceptions flagged in this session.');
  } else {
    for (const m of detail.misconceptions) {
      addBody(`${m.misconceptionTitle} (${m.conceptName} · ${m.severity})`, 10, [180, 83, 9]);
      addBody(`${m.description} — Quote: "${m.evidenceQuote}"`, 9);
    }
  }

  addHeading('5. Personalized Learning Recommendations');
  if (detail.recommendations.length === 0) {
    addBody('No pending recommendations generated.');
  } else {
    for (const rec of detail.recommendations) {
      addBody(`${rec.title} (${rec.priority} priority)`, 10, [15, 23, 42]);
      addBody(rec.rationale, 9);
    }
  }

  addBody(
    'Ethics Notice: AI-assisted evaluation evidence is provided for formative learning and faculty review and must not be used for automated high-stakes academic decisions.',
    8,
    [100, 116, 139],
  );

  doc.save(`vivamind-report-session-${detail.session.id}.pdf`);
}
