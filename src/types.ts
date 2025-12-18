// Raw API response from getIncompleteAttempt endpoint
export interface GetIncompleteAttemptApiResponse {
  success: boolean;
  attempt: {
    id: string;
    user_id: string;
    guess_1: string | null;
    guess_2: string | null;
    guess_3: string | null;
    score_1: number | null;
    score_2: number | null;
    score_3: number | null;
    final_score: number | null;
    created_at: string;
    updated_at: string;
    image_url: string;
  } | null;
}

// Normalized response from getIncompleteAttempt endpoint
export interface GetIncompleteAttemptResponse {
  imageUrl: string;
  attemptId: string;
  userId?: string;
  roundId?: string;
  existingAttempts?: Array<{
    attemptNumber: number;
    guess: string;
    score: number;
  }>;
}

// Request body for submitGuess endpoint
export interface SubmitGuessRequest {
  guess: string;
}

// Raw API response from submitGuess endpoint
export interface SubmitGuessApiResponse {
  message: string;
  score: number;
  guessNumber: number;
  remainingAttempts: number;
  isGameComplete: boolean;
  finalScore: number;
  updatedAttempt?: {
    id: string;
    user_id: string;
    guess_1: string | null;
    score_1: number | null;
    guess_2: string | null;
    score_2: number | null;
    guess_3: string | null;
    score_3: number | null;
    final_score: number | null;
    created_at: string;
    updated_at: string;
    prompt?: string;
    image_url: string;
  };
}

// Normalized response from submitGuess endpoint
export interface SubmitGuessResponse {
  score: number;
  maxAttemptsReached: boolean;
  expectedResult?: string;
  attemptNumber?: number;
  feedback?: string;
}

// Combined data for tracking each attempt
export interface AttemptResult {
  attemptNumber: number;
  guess: string;
  score: number;
  imageUrl: string;
}

// Round result after all 3 attempts
export interface RoundResult {
  roundNumber: number;
  imageUrl: string;
  attempts: AttemptResult[];
  expectedResult: string;
  bestScore: number;
  averageScore: number;
}

// Prompt history entry for tracking prompt evolution
export interface PromptHistoryEntry {
  timestamp: Date;
  systemPrompt: string;
  userPromptTemplate: string;
  roundResults: RoundResult[];
  averageScore: number;
}

// Configuration interface
export interface AppConfig {
  supabase: {
    baseUrl: string;
    apiKey: string;
    authToken: string;
    baggage: string;
  };
  openrouter: {
    apiKey: string;
    model: string;
  };
  scoreThreshold: number;
  maxAttemptsPerImage: number;
  maxRounds: number;
}
