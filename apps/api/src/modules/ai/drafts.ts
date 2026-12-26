/**
 * F60 — drafts for teachers: a message to a family, a question paper, a lesson plan, a report card
 * remark. Nothing is sent or saved here; the teacher reads, edits and uses it.
 *
 * A request never carries a child's name: the teacher adds it afterwards if they wish.
 */
import type { AiLanguage, AiProvider, Band } from './provider';

export const MESSAGE_PURPOSES = ['praise', 'missing_work', 'needs_practice', 'meet'] as const;
export type MessagePurpose = (typeof MESSAGE_PURPOSES)[number];
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export type Subject = { subject: string; grade: string };
export type DraftRequest = { language: AiLanguage } & (
  | ({ kind: 'message'; purpose: MessagePurpose } & Subject)
  | ({ kind: 'paper'; topic: string; difficulty: Difficulty; questions: number } & Subject)
  | ({ kind: 'lesson'; topic: string; minutes: number } & Subject)
  | ({ kind: 'remark'; level: Band } & Subject)
);

/** Longer than a parent's reply: a lesson plan takes a while to write. */
const DRAFT_TIMEOUT_MS = 40_000;

const SYSTEM = [
  'You help a teacher at a school in Kerala. Write only the text asked for, ready to edit.',
  'Use plain text without markdown symbols. Never invent a name, date, mark or event.',
].join(' ');

function instruction(r: DraftRequest): string {
  const about = `Subject: ${r.subject}. Class: ${r.grade}.`;
  switch (r.kind) {
    case 'message': {
      const reason = {
        praise: 'to say their child is doing well',
        missing_work: 'to say some homework has not been handed in',
        needs_practice: 'to say their child would benefit from more practice',
        meet: 'to ask them to meet the teacher',
      }[r.purpose];
      return `${about} Write a short, warm message from the teacher to a parent ${reason}. Say "your child".`;
    }
    case 'paper':
      return `${about} Write ${r.questions} ${r.difficulty} questions on the topic "${r.topic}", numbered, with marks for each, then a short answer key.`;
    case 'lesson':
      return `${about} Write a ${r.minutes} minute lesson plan on "${r.topic}": aim, materials, steps with timings, a check for understanding and homework.`;
    case 'remark':
      return `${about} Write one report card remark of at most 40 words for a child whose level is ${r.level} (high, good, fair or low). Be encouraging, with no label and no comparison.`;
  }
}

/** Fixed wording for when no AI service is connected. */
function template(r: DraftRequest): string {
  const ml = r.language === 'ml';
  switch (r.kind) {
    case 'message':
      return {
        praise: ml
          ? `പ്രിയ രക്ഷിതാവേ, ${r.subject} വിഷയത്തിൽ നിങ്ങളുടെ കുട്ടി നന്നായി പഠിക്കുന്നുണ്ട്. വീട്ടിലെ പ്രോത്സാഹനം തുടരുക.`
          : `Dear parent, your child is doing well in ${r.subject}. Please keep encouraging them at home.`,
        missing_work: ml
          ? `പ്രിയ രക്ഷിതാവേ, ${r.subject} വിഷയത്തിലെ ചില ഗൃഹപാഠങ്ങൾ ലഭിച്ചിട്ടില്ല. അവ പൂർത്തിയാക്കാൻ സഹായിക്കാമോ?`
          : `Dear parent, some ${r.subject} homework has not been handed in. Could you help your child finish it?`,
        needs_practice: ml
          ? `പ്രിയ രക്ഷിതാവേ, ${r.subject} വിഷയത്തിൽ കുറച്ചുകൂടി പരിശീലനം നിങ്ങളുടെ കുട്ടിക്ക് സഹായകമാകും. ദിവസവും അല്പസമയം ഒരുമിച്ച് ചെലവഴിക്കാമോ?`
          : `Dear parent, a little more practice in ${r.subject} would help your child. Could you spend a few minutes on it together each day?`,
        meet: ml
          ? `പ്രിയ രക്ഷിതാവേ, ${r.subject} വിഷയത്തെക്കുറിച്ച് സംസാരിക്കാൻ ആഗ്രഹിക്കുന്നു. സൗകര്യമുള്ള ഒരു സമയം അറിയിക്കാമോ?`
          : `Dear parent, I would like to talk with you about ${r.subject}. Could you tell me a time that suits you?`,
      }[r.purpose];
    case 'paper': {
      const stems = ml
        ? ['നിർവചിക്കുക', 'ഒരു ഉദാഹരണം സഹിതം വിശദീകരിക്കുക', 'രണ്ട് പ്രധാന കാര്യങ്ങൾ എഴുതുക', 'ചുരുക്കി വിവരിക്കുക', 'നിത്യജീവിതത്തിലെ ഒരു ഉപയോഗം എഴുതുക']
        : ['Define', 'Explain with an example', 'Write two main points about', 'Describe briefly', 'Give one use in daily life of'];
      const lines = Array.from({ length: r.questions }, (_, i) =>
        ml ? `${i + 1}. ${r.topic}: ${stems[i % stems.length]}. (2)` : `${i + 1}. ${stems[i % stems.length]}: ${r.topic}. (2)`,
      );
      return [`${r.subject} — ${r.topic}`, ...lines].join('\n');
    }
    case 'lesson': {
      const part = (share: number) => Math.round(r.minutes * share);
      return ml
        ? `${r.subject}: ${r.topic} (${r.minutes} മിനിറ്റ്)\n\n1. ആമുഖം, അറിയാവുന്നത് ചോദിക്കുക (${part(0.15)} മി)\n2. വിശദീകരണം (${part(0.35)} മി)\n3. കൂട്ടമായി പ്രവർത്തനം (${part(0.3)} മി)\n4. മനസ്സിലായോ എന്ന് പരിശോധിക്കുക (${part(0.15)} മി)\n5. ഗൃഹപാഠം (${part(0.05)} മി)`
        : `${r.subject}: ${r.topic} (${r.minutes} minutes)\n\n1. Opening: ask what they already know (${part(0.15)} min)\n2. Explain (${part(0.35)} min)\n3. Activity in groups (${part(0.3)} min)\n4. Check understanding (${part(0.15)} min)\n5. Homework (${part(0.05)} min)`;
    }
    case 'remark':
      return {
        high: ml ? `${r.subject}: മികച്ച പ്രകടനം. ഇതേ താൽപ്പര്യം തുടരുക.` : `Excellent work in ${r.subject}. Keep up the same interest.`,
        good: ml ? `${r.subject}: നല്ല പുരോഗതി. സ്ഥിരമായ പരിശീലനം ഇനിയും സഹായിക്കും.` : `Good progress in ${r.subject}. Regular practice will take it further.`,
        fair: ml ? `${r.subject}: ശ്രമം കാണുന്നുണ്ട്. അടിസ്ഥാന ആശയങ്ങൾ വീണ്ടും പരിശീലിക്കുക.` : `Is making an effort in ${r.subject}. More practice of the basics will help.`,
        low: ml ? `${r.subject}: കൂടുതൽ പിന്തുണ സഹായകമാകും. ഒരുമിച്ച് ഘട്ടംഘട്ടമായി മുന്നേറാം.` : `Would benefit from extra support in ${r.subject}. We will work on it step by step.`,
      }[r.level];
  }
}

export async function writeDraft(provider: AiProvider, request: DraftRequest): Promise<string> {
  if (!provider.write) return template(request);
  const language = request.language === 'ml' ? 'Malayalam' : 'English';
  return provider.write(`${SYSTEM} Answer in ${language}.`, instruction(request), DRAFT_TIMEOUT_MS);
}
