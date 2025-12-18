import { config, ENDPOINTS } from "./config.js";
import type {
  GetIncompleteAttemptResponse,
  GetIncompleteAttemptApiResponse,
  SubmitGuessResponse,
  SubmitGuessApiResponse,
} from "./types.js";

// Custom error for when no incomplete attempt is available
export class NoIncompleteAttemptError extends Error {
  constructor(message: string = "No incomplete attempt available") {
    super(message);
    this.name = "NoIncompleteAttemptError";
  }
}

// Debug logging helper
const DEBUG = process.env.DEBUG === "1" || process.env.DEBUG === "true";

function debugLog(message: string, ...args: any[]): void {
  if (DEBUG) {
    console.log(`[DEBUG] ${message}`, ...args);
  }
}

// Create a custom fetch that handles SSL certificate issues
// This is useful for development environments with corporate proxies or local SSL issues
const customFetch = async (
  url: string,
  options?: RequestInit
): Promise<Response> => {
  const tlsRejectUnauthorized = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  debugLog(`Fetching URL: ${url}`);
  debugLog(`NODE_TLS_REJECT_UNAUTHORIZED: ${tlsRejectUnauthorized}`);

  // If NODE_TLS_REJECT_UNAUTHORIZED is set to '0', use undici with SSL verification disabled
  // This allows self-signed certificates (useful for corporate proxies or local dev)
  if (tlsRejectUnauthorized === "0") {
    debugLog("SSL verification disabled - using undici with custom agent");
    try {
      // Use dynamic import for undici to avoid module resolution issues
      const undici = await import("undici");
      const dispatcher = new undici.Agent({
        connect: {
          rejectUnauthorized: false,
        },
      });
      debugLog("Using undici fetch with custom dispatcher");
      return (await undici.fetch(url, {
        ...options,
        dispatcher,
      } as any)) as Response;
    } catch (error) {
      debugLog("Failed to import undici, falling back to native fetch:", error);
      // Fall back to native fetch - Node.js will respect NODE_TLS_REJECT_UNAUTHORIZED globally
      return fetch(url, options);
    }
  }

  // Otherwise use native fetch (which uses undici under the hood)
  debugLog("Using native fetch");
  return fetch(url, options);
};

function getHeaders(): Record<string, string> {
  return {
    accept: "*/*",
    apikey: config.supabase.apiKey,
    authorization: `Bearer ${config.supabase.authToken}`,
    baggage: config.supabase.baggage,
    "content-type": "application/json",
    "x-client-info": "supabase-js-web/2.49.8",
  };
}

export async function getIncompleteAttempt(): Promise<GetIncompleteAttemptResponse> {
  const url = ENDPOINTS.getIncompleteAttempt;
  debugLog(`getIncompleteAttempt: Calling ${url}`);

  try {
    const response = await customFetch(url, {
      method: "POST",
      headers: getHeaders(),
    });

    debugLog(`getIncompleteAttempt: Response status ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      debugLog(`getIncompleteAttempt: Error response: ${errorText}`);
      throw new Error(
        `getIncompleteAttempt failed: ${response.status} - ${errorText}`
      );
    }

    const apiResponse =
      (await response.json()) as GetIncompleteAttemptApiResponse;
    debugLog(
      `getIncompleteAttempt: Success, received API response:`,
      JSON.stringify(apiResponse, null, 2)
    );

    // Validate response structure
    if (!apiResponse || typeof apiResponse !== "object") {
      const errorMsg = `Invalid response format: expected object, got ${typeof apiResponse}. Response: ${JSON.stringify(
        apiResponse
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    if (!apiResponse.success) {
      const errorMsg = `API returned success: false. Response: ${JSON.stringify(
        apiResponse,
        null,
        2
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    if (!apiResponse.attempt) {
      // No incomplete attempt available - this is a valid state
      debugLog("No incomplete attempt available");
      throw new NoIncompleteAttemptError("No incomplete attempt available");
    }

    if (!apiResponse.attempt.image_url) {
      const errorMsg = `Response missing required 'attempt.image_url' field. Full response: ${JSON.stringify(
        apiResponse,
        null,
        2
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    if (!apiResponse.attempt.id) {
      const errorMsg = `Response missing required 'attempt.id' field. Full response: ${JSON.stringify(
        apiResponse,
        null,
        2
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    // Extract existing attempts if any
    const existingAttempts: Array<{
      attemptNumber: number;
      guess: string;
      score: number;
    }> = [];
    if (apiResponse.attempt.guess_1 && apiResponse.attempt.score_1 !== null) {
      existingAttempts.push({
        attemptNumber: 1,
        guess: apiResponse.attempt.guess_1,
        score: apiResponse.attempt.score_1,
      });
    }
    if (apiResponse.attempt.guess_2 && apiResponse.attempt.score_2 !== null) {
      existingAttempts.push({
        attemptNumber: 2,
        guess: apiResponse.attempt.guess_2,
        score: apiResponse.attempt.score_2,
      });
    }
    if (apiResponse.attempt.guess_3 && apiResponse.attempt.score_3 !== null) {
      existingAttempts.push({
        attemptNumber: 3,
        guess: apiResponse.attempt.guess_3,
        score: apiResponse.attempt.score_3,
      });
    }

    // Transform API response to expected format
    const normalizedResponse: GetIncompleteAttemptResponse = {
      imageUrl: apiResponse.attempt.image_url,
      attemptId: apiResponse.attempt.id,
      userId: apiResponse.attempt.user_id,
      existingAttempts:
        existingAttempts.length > 0 ? existingAttempts : undefined,
    };

    if (existingAttempts.length > 0) {
      console.log(
        `📝 Found ${existingAttempts.length} existing attempt(s) for this image`
      );
      existingAttempts.forEach((att) => {
        console.log(
          `   Attempt ${att.attemptNumber}: "${
            att.guess
          }" (score: ${att.score.toFixed(1)})`
        );
      });
    }

    debugLog(
      `getIncompleteAttempt: Normalized response:`,
      JSON.stringify(normalizedResponse, null, 2)
    );
    return normalizedResponse;
  } catch (error) {
    debugLog(`getIncompleteAttempt: Caught error:`, error);
    if (error instanceof Error) {
      // Check for SSL certificate errors
      if (
        error.message.includes("certificate") ||
        error.message.includes("SELF_SIGNED_CERT")
      ) {
        console.error("🔒 SSL Certificate Error detected!");
        console.error(
          "   This usually happens with corporate proxies or self-signed certificates."
        );
        console.error(
          "   Solution: Set NODE_TLS_REJECT_UNAUTHORIZED=0 in your environment"
        );
        console.error("   Example: NODE_TLS_REJECT_UNAUTHORIZED=0 npm run dev");
      }
    }
    throw error;
  }
}

export async function assignNewPrompt(): Promise<GetIncompleteAttemptResponse> {
  const url = ENDPOINTS.assignPrompt;
  debugLog(`assignNewPrompt: Calling ${url}`);

  try {
    const response = await customFetch(url, {
      method: "POST",
      headers: getHeaders(),
    });

    debugLog(`assignNewPrompt: Response status ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      debugLog(`assignNewPrompt: Error response: ${errorText}`);
      throw new Error(
        `assignNewPrompt failed: ${response.status} - ${errorText}`
      );
    }

    const apiResponse =
      (await response.json()) as GetIncompleteAttemptApiResponse;
    debugLog(
      `assignNewPrompt: Success, received API response:`,
      JSON.stringify(apiResponse, null, 2)
    );

    // Validate response structure
    if (!apiResponse || typeof apiResponse !== "object") {
      const errorMsg = `Invalid response format: expected object, got ${typeof apiResponse}. Response: ${JSON.stringify(
        apiResponse
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    if (!apiResponse.success) {
      const errorMsg = `API returned success: false. Response: ${JSON.stringify(
        apiResponse,
        null,
        2
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    if (!apiResponse.attempt) {
      // This shouldn't happen for assignPrompt, but handle it gracefully
      debugLog("No attempt returned from assignPrompt");
      throw new NoIncompleteAttemptError(
        "No attempt returned from assignPrompt"
      );
    }

    if (!apiResponse.attempt.image_url) {
      const errorMsg = `Response missing required 'attempt.image_url' field. Full response: ${JSON.stringify(
        apiResponse,
        null,
        2
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    if (!apiResponse.attempt.id) {
      const errorMsg = `Response missing required 'attempt.id' field. Full response: ${JSON.stringify(
        apiResponse,
        null,
        2
      )}`;
      console.error("❌", errorMsg);
      throw new Error(errorMsg);
    }

    // Extract existing attempts if any
    const existingAttempts: Array<{
      attemptNumber: number;
      guess: string;
      score: number;
    }> = [];
    if (apiResponse.attempt.guess_1 && apiResponse.attempt.score_1 !== null) {
      existingAttempts.push({
        attemptNumber: 1,
        guess: apiResponse.attempt.guess_1,
        score: apiResponse.attempt.score_1,
      });
    }
    if (apiResponse.attempt.guess_2 && apiResponse.attempt.score_2 !== null) {
      existingAttempts.push({
        attemptNumber: 2,
        guess: apiResponse.attempt.guess_2,
        score: apiResponse.attempt.score_2,
      });
    }
    if (apiResponse.attempt.guess_3 && apiResponse.attempt.score_3 !== null) {
      existingAttempts.push({
        attemptNumber: 3,
        guess: apiResponse.attempt.guess_3,
        score: apiResponse.attempt.score_3,
      });
    }

    // Transform API response to expected format
    const normalizedResponse: GetIncompleteAttemptResponse = {
      imageUrl: apiResponse.attempt.image_url,
      attemptId: apiResponse.attempt.id,
      userId: apiResponse.attempt.user_id,
      existingAttempts:
        existingAttempts.length > 0 ? existingAttempts : undefined,
    };

    if (existingAttempts.length > 0) {
      console.log(
        `📝 Found ${existingAttempts.length} existing attempt(s) for this image`
      );
      existingAttempts.forEach((att) => {
        console.log(
          `   Attempt ${att.attemptNumber}: "${
            att.guess
          }" (score: ${att.score.toFixed(1)})`
        );
      });
    }

    debugLog(
      `assignNewPrompt: Normalized response:`,
      JSON.stringify(normalizedResponse, null, 2)
    );
    return normalizedResponse;
  } catch (error) {
    debugLog(`assignNewPrompt: Caught error:`, error);
    if (error instanceof Error) {
      // Check for SSL certificate errors
      if (
        error.message.includes("certificate") ||
        error.message.includes("SELF_SIGNED_CERT")
      ) {
        console.error("🔒 SSL Certificate Error detected!");
        console.error(
          "   This usually happens with corporate proxies or self-signed certificates."
        );
        console.error(
          "   Solution: Set NODE_TLS_REJECT_UNAUTHORIZED=0 in your environment"
        );
        console.error("   Example: NODE_TLS_REJECT_UNAUTHORIZED=0 npm run dev");
      }
    }
    throw error;
  }
}

export async function submitGuess(guess: string): Promise<SubmitGuessResponse> {
  const url = ENDPOINTS.submitGuess;
  debugLog(`submitGuess: Calling ${url} with guess: "${guess}"`);

  try {
    const response = await customFetch(url, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ guess }),
    });

    debugLog(`submitGuess: Response status ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      debugLog(`submitGuess: Error response: ${errorText}`);

      // Handle rate limiting with retryAfter information
      if (response.status === 429) {
        try {
          const errorData = JSON.parse(errorText);
          if (errorData.retryAfter) {
            const rateLimitError = new Error(
              `Rate limited: ${errorData.message || errorText}`
            );
            (rateLimitError as any).retryAfter = errorData.retryAfter;
            (rateLimitError as any).statusCode = 429;
            throw rateLimitError;
          }
        } catch {
          // If parsing fails, fall through to generic error
        }
      }

      throw new Error(`submitGuess failed: ${response.status} - ${errorText}`);
    }

    const apiResponse = (await response.json()) as SubmitGuessApiResponse;
    debugLog(`submitGuess: Success, score: ${apiResponse.score}`);

    // Transform API response to expected format
    const normalizedResponse: SubmitGuessResponse = {
      score: apiResponse.score,
      maxAttemptsReached:
        apiResponse.isGameComplete || apiResponse.remainingAttempts === 0,
      expectedResult: apiResponse.updatedAttempt?.prompt,
      attemptNumber: apiResponse.guessNumber,
      feedback: apiResponse.message,
    };

    return normalizedResponse;
  } catch (error) {
    debugLog(`submitGuess: Caught error:`, error);
    if (error instanceof Error) {
      // Check for SSL certificate errors
      if (
        error.message.includes("certificate") ||
        error.message.includes("SELF_SIGNED_CERT")
      ) {
        console.error("🔒 SSL Certificate Error detected!");
        console.error(
          "   This usually happens with corporate proxies or self-signed certificates."
        );
        console.error(
          "   Solution: Set NODE_TLS_REJECT_UNAUTHORIZED=0 in your environment"
        );
        console.error("   Example: NODE_TLS_REJECT_UNAUTHORIZED=0 npm run dev");
      }
    }
    throw error;
  }
}

// Retry wrapper with exponential backoff
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelayMs: number = 1000
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      debugLog(`withRetry: Attempt ${attempt + 1}/${maxRetries + 1}`);
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      debugLog(`withRetry: Attempt ${attempt + 1} failed:`, lastError.message);

      if (attempt < maxRetries) {
        // Use retryAfter from error if available (for rate limiting), otherwise use exponential backoff
        const retryAfter = (error as any)?.retryAfter;
        const delay = retryAfter
          ? retryAfter * 1000 // Convert seconds to milliseconds
          : baseDelayMs * Math.pow(2, attempt);
        console.log(`Retry ${attempt + 1}/${maxRetries} after ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  debugLog(`withRetry: All ${maxRetries + 1} attempts failed`);
  throw lastError;
}
