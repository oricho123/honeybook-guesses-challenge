import dotenv from "dotenv";
import type { AppConfig } from "./types.js";

dotenv.config();

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] ?? defaultValue;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const config: AppConfig = {
  supabase: {
    baseUrl: "https://bclklnhnvlqcybfsmrgg.supabase.co/functions/v1",
    apiKey: getEnvVar("SUPABASE_API_KEY"),
    authToken: getEnvVar("SUPABASE_AUTH_TOKEN"),
    baggage: getEnvVar("SUPABASE_BAGGAGE", "routingKey=orila"),
  },
  openrouter: {
    apiKey: getEnvVar("OPENROUTER_API_KEY"),
    model: getEnvVar("OPENROUTER_MODEL", "openai/gpt-4o"), // Default to GPT-4o vision model via OpenRouter
  },
  scoreThreshold: parseFloat(getEnvVar("SCORE_THRESHOLD", "90")),
  maxAttemptsPerImage: 3,
  maxRounds: parseInt(getEnvVar("MAX_ROUNDS", "100"), 10),
};

export const ENDPOINTS = {
  getIncompleteAttempt: `${config.supabase.baseUrl}/getIncompleteAttempt`,
  submitGuess: `${config.supabase.baseUrl}/submitGuess`,
  assignPrompt: `${config.supabase.baseUrl}/assignPrompt`,
} as const;
