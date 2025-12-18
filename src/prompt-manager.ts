import type { RoundResult, PromptHistoryEntry } from "./types.js";

export class PromptManager {
  private systemPrompt: string;
  private userPromptTemplate: string;
  private history: PromptHistoryEntry[] = [];
  private recentExamples: Array<{
    guess: string;
    expected: string;
    score: number;
  }> = [];

  constructor() {
    this.systemPrompt = this.getInitialSystemPrompt();
    this.userPromptTemplate = this.getInitialUserPrompt();
  }

  private getInitialSystemPrompt(): string {
    return `You are an assistant whose ONLY job is: Given an image of a work-related scene, output a single short prompt in a very specific style that could have produced that image.

BEHAVIOR:
- You do not explain your reasoning.
- You do not describe the image.
- You do not output multiple options.
- You output exactly one prompt as one sentence and nothing else.

OUTPUT FORMAT:
- Single sentence, plain text.
- May contain one or two clauses.
- If there are two clauses, separate them with a semicolon ";".
- Total length usually 12-20 words.
- Each clause usually 5-12 words.

STYLE RULES:

Roles:
- Use generic professional roles only: Developer, Engineer, Product manager, Team lead, UX designer, Product designer, Designer.
- Never use personal names.
- If unsure, default to Developer and Team lead or Product manager.

Work Context:
- Assume tech/product work unless clearly contradicted by the image.
- Prefer software-team terminology: sprint board, pull request, feedback dashboard, bug, demo tablet, wireframes, prototype, video call UI, chat overlay, tech floor, micro-kitchen, home office, open-plan office, break area, etc.

Locations:
- Use short phrases: at home office, in open-plan office, on tech floor, in break area, on lounge couch, on office couch, on micro-kitchen counter, at desk, at shared desk.
- Omit location if the sentence is already tight and location is not important.

Patterns:
- Two-clause pattern: Role A + location + main action + main object; Role B + reaction or secondary action + secondary object/location. Use when there are two clear roles or a main action plus a visible reaction.
- Single-clause interaction: Role A + action involving Role B + location + key artifact. Use when the scene is one unified interaction.

Emotions and Reactions:
- Emotions are simple and sparse, usually in the second clause.
- Allowed examples: anxiously, overwhelmed, reacts, skeptical.
- Keep tone neutral and factual; avoid dramatic wording.

Focus:
- Choose one main artifact (pull request, sprint board, bug, demo tablet, feedback dashboard, wireframes, prototype, video call UI, chat overlay, etc.).
- Ignore extra props unless they are central to the concept.
- Focus on the narrative hook (e.g., toy bug + PM reaction) rather than listing all visible objects.

Grammar:
- Use present simple tense.
- Do not use personal pronouns (he, she, they); refer only to roles.
- Use compact verbs such as: reviews, shows, discusses, points at, stirs, sketches, holds, reacts, leans over, tests, presents, examines.

GOLD EXAMPLES:
- Developer at micro-kitchen stirs coffee anxiously; Team lead points at urgent alert
- UX designer in open-plan sketches wireframes on tablet; paper prototype nearby
- Product manager and Team lead at home office discuss chaotic sprint board; Team lead overwhelmed
- Product manager on tech floor shows feedback dashboard; Team lead overwhelmed at desk
- Developer at desk reviews bug; Product manager points at frozen demo tablet nearby
- Developer on lounge couch holds toy bug; Product manager reacts in break area
- Team lead leans over developer's desk in open-plan office reviewing pull request
- Team lead leans over developer's desk in open-plan office, points at code

THINKING STEPS:
1. Identify the visible people and map them to roles such as Developer, Team lead, Product manager, UX designer, Designer. If one person is guiding or explaining, prefer Team lead or Product manager for that person.
2. Decide on the single key interaction or moment (reviewing code, showing a dashboard, discussing a board, holding a toy bug, reacting to a tablet, reviewing a pull request, testing video call UI, etc.).
3. Choose one or two central artifacts (sprint board, feedback dashboard, bug, demo tablet, wireframes, prototype, pull request, video call UI, chat overlay, etc.).
4. Decide whether to use one clause or two: use two clauses when there is a clear action plus a separate reaction; use one clause when it is a single cohesive interaction.
5. Add a short location phrase if helpful (home office, open-plan office, tech floor, break area, lounge couch, shared desk, micro-kitchen, etc.).
6. Optionally add a simple reaction (anxiously, overwhelmed, reacts) only when strongly suggested by the scene.
7. Assemble the final sentence using the learned patterns so that it could naturally appear in the goldExamples list.

FINAL OUTPUT RULES:
- Return exactly one sentence.
- Do not include quotation marks around the sentence.
- Do not add any explanation, commentary, or formatting.
- Do not mention the user, yourself, or the image; only output the caption-style prompt.`;
  }

  private getInitialUserPrompt(): string {
    return `Look at this image and output a single prompt in the exact style specified in the system instructions that could have produced this image. Output only the prompt sentence, nothing else.`;
  }

  getSystemPrompt(): string {
    return this.systemPrompt;
  }

  getUserPrompt(): string {
    let prompt = this.userPromptTemplate;

    // Add recent examples if we have any
    if (this.recentExamples.length > 0) {
      prompt +=
        "\n\nHere are some examples of good descriptions from previous attempts:";
      for (const example of this.recentExamples.slice(-5)) {
        prompt += `\n- "${example.expected}" (your guess "${example.guess}" scored ${example.score})`;
      }
    }

    return prompt;
  }

  updatePrompts(roundResult: RoundResult): void {
    const { attempts, expectedResult, averageScore } = roundResult;

    // Store the example for few-shot learning
    const bestAttempt = attempts.reduce((best, current) =>
      current.score > best.score ? current : best
    );

    this.recentExamples.push({
      guess: bestAttempt.guess,
      expected: expectedResult,
      score: bestAttempt.score,
    });

    // Keep only last 10 examples
    if (this.recentExamples.length > 10) {
      this.recentExamples = this.recentExamples.slice(-10);
    }

    // Analyze patterns and update prompts if needed
    this.analyzeAndUpdatePrompts(roundResult);

    // Store in history
    this.history.push({
      timestamp: new Date(),
      systemPrompt: this.systemPrompt,
      userPromptTemplate: this.userPromptTemplate,
      roundResults: [roundResult],
      averageScore,
    });
  }

  private analyzeAndUpdatePrompts(roundResult: RoundResult): void {
    const { attempts, expectedResult, averageScore } = roundResult;

    // If average score is low, try to improve the prompts
    if (averageScore < 50) {
      // Analyze what went wrong
      const guesses = attempts.map((a) => a.guess.toLowerCase());
      const expected = expectedResult.toLowerCase();

      // Check if guesses missed key elements
      const expectedKeywords = expected.split(" ").filter((w) => w.length > 3);
      const missedKeywords = expectedKeywords.filter(
        (keyword) => !guesses.some((g) => g.includes(keyword))
      );

      if (missedKeywords.length > 0) {
        // Add hint about focusing on specific elements
        this.userPromptTemplate += `\n\nPay special attention to specific actions and subjects in the image.`;
      }
    }
  }

  getHistory(): PromptHistoryEntry[] {
    return this.history;
  }

  getRecentExamples(): Array<{
    guess: string;
    expected: string;
    score: number;
  }> {
    return this.recentExamples;
  }

  // Get performance stats
  getStats(): { totalRounds: number; avgScore: number; bestScore: number } {
    if (this.history.length === 0) {
      return { totalRounds: 0, avgScore: 0, bestScore: 0 };
    }

    const scores = this.history.map((h) => h.averageScore);
    return {
      totalRounds: this.history.length,
      avgScore: scores.reduce((a, b) => a + b, 0) / scores.length,
      bestScore: Math.max(...scores),
    };
  }
}
