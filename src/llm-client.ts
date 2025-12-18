import { OpenRouter } from "@openrouter/sdk";
import { config } from "./config.js";

const openrouter = new OpenRouter({
  apiKey: config.openrouter.apiKey,
});

// Debug logging helper
const DEBUG = process.env.DEBUG === "1" || process.env.DEBUG === "true";

function debugLog(message: string, ...args: any[]): void {
  if (DEBUG) {
    console.log(`[DEBUG] ${message}`, ...args);
  }
}

// Test OpenRouter API connection with a simple call
export async function testOpenAIConnection(): Promise<{
  success: boolean;
  error?: string;
  details?: any;
}> {
  console.log("\n🔍 Testing OpenRouter API connection...");
  console.log(`   Model: ${config.openrouter.model}`);
  console.log(
    `   API Key: ${
      config.openrouter.apiKey
        ? `${config.openrouter.apiKey.substring(
            0,
            7
          )}...${config.openrouter.apiKey.substring(
            config.openrouter.apiKey.length - 4
          )}`
        : "NOT SET"
    }`
  );

  try {
    const response = await openrouter.chat.send({
      model: config.openrouter.model,
      messages: [
        {
          role: "user",
          content: 'Say "test" if you can read this.',
        },
      ],
      maxTokens: 10,
    });

    const content = response.choices[0]?.message?.content;
    console.log(`✅ OpenRouter API test successful! Response: "${content}"`);
    if (response.usage) {
      console.log(`   Usage: ${JSON.stringify(response.usage)}`);
    }

    // Test vision capability with a simple test image
    console.log("\n🔍 Testing vision capability...");
    try {
      await openrouter.chat.send({
        model: config.openrouter.model,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "What do you see?",
              },
              {
                type: "image_url",
                imageUrl: {
                  url: "https://via.placeholder.com/1x1.png", // Tiny test image
                },
              },
            ],
          },
        ],
        maxTokens: 10,
      });
      console.log("✅ Vision capability test passed!");
      return { success: true, details: { usage: response.usage } };
    } catch (visionError: any) {
      const visionErrorMessage = visionError?.message || String(visionError);
      if (
        visionErrorMessage.includes(
          "No endpoints found that support image input"
        ) ||
        visionErrorMessage.includes("image input") ||
        visionErrorMessage.includes("vision")
      ) {
        console.error("❌ Vision capability test failed!");
        console.error(`\n🖼️  VISION MODEL ERROR:`);
        console.error(
          `   The model "${config.openrouter.model}" does not support image/vision input.`
        );
        console.error("   Please use a vision-capable model such as:");
        console.error("   - openai/gpt-4o (recommended)");
        console.error("   - openai/gpt-4-turbo");
        console.error("   - anthropic/claude-3-opus");
        console.error("   - anthropic/claude-3-sonnet");
        console.error("   - google/gemini-pro-vision");
        console.error(
          `\n   Update your OPENROUTER_MODEL environment variable or .env file.\n`
        );
        return {
          success: false,
          error: `Model ${config.openrouter.model} does not support vision`,
          details: { visionError: visionErrorMessage },
        };
      }
      // If it's a different error (like network), just warn but don't fail
      console.log(
        "⚠️  Vision test inconclusive (non-vision error), continuing anyway..."
      );
      return { success: true, details: { usage: response.usage } };
    }
  } catch (error: any) {
    const errorDetails = {
      message: error.message,
      code: error.code,
      status: error.status,
    };

    console.error("❌ OpenRouter API test failed!");
    console.error(`   Error: ${error.message}`);
    console.error(`   Code: ${error.code || "N/A"}`);
    console.error(`   Status: ${error.status || "N/A"}`);

    if (
      error.message?.includes("quota") ||
      error.message?.includes("billing") ||
      error.code === "insufficient_quota"
    ) {
      console.error("\n💳 QUOTA ISSUE DETECTED:");
      console.error(
        "   Your OpenRouter account has no credits/quota remaining."
      );
      console.error("   This means:");
      console.error(
        "   1. Your API key is VALID (otherwise you'd get auth error)"
      );
      console.error("   2. But you have no credits/quota to make calls");
      console.error("   3. Go to: https://openrouter.ai/credits");
      console.error("   4. Add credits to your account\n");
    } else if (
      error.message?.includes("Invalid API key") ||
      error.message?.includes("authentication") ||
      error.code === "invalid_api_key"
    ) {
      console.error("\n🔑 API KEY ISSUE:");
      console.error(
        "   Your OpenRouter API key is invalid or not set correctly."
      );
      console.error("   Check your OPENROUTER_API_KEY environment variable.");
      console.error("   Get your API key at: https://openrouter.ai/keys\n");
    }

    return { success: false, error: error.message, details: errorDetails };
  }
}

export async function analyzeImage(
  imageUrl: string,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  debugLog(
    `analyzeImage: Starting analysis for image: ${imageUrl.substring(0, 60)}...`
  );
  debugLog(`analyzeImage: System prompt length: ${systemPrompt.length} chars`);
  debugLog(
    `analyzeImage: System prompt preview: ${systemPrompt.substring(0, 200)}...`
  );
  debugLog(`analyzeImage: User prompt: ${userPrompt}`);

  try {
    const response = await openrouter.chat.send({
      model: config.openrouter.model,
      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: userPrompt,
            },
            {
              type: "image_url",
              imageUrl: {
                url: imageUrl,
                detail: "high",
              },
            },
          ],
        },
      ],
      maxTokens: 300,
      temperature: 0.7,
    });

    debugLog(
      `analyzeImage: Response received, usage:`,
      JSON.stringify(response.usage)
    );

    const messageContent = response.choices[0]?.message?.content;
    if (!messageContent) {
      throw new Error("No response from OpenRouter");
    }

    // Handle content that might be string or array
    let content: string;
    if (typeof messageContent === "string") {
      content = messageContent;
    } else if (Array.isArray(messageContent)) {
      // Extract text from content array
      const textContent = messageContent.find((item) => item.type === "text");
      if (
        textContent &&
        typeof textContent === "object" &&
        "text" in textContent
      ) {
        content = textContent.text;
      } else {
        throw new Error("No text content in OpenRouter response");
      }
    } else {
      throw new Error("Unexpected content format from OpenRouter");
    }

    const tokensUsed =
      response.usage?.totalTokens || response.usage?.promptTokens || "N/A";
    console.log(`✅ OpenRouter call successful! Tokens used: ${tokensUsed}`);
    return content.trim();
  } catch (error: any) {
    // Check for vision model error
    if (
      error.message?.includes("No endpoints found that support image input") ||
      error.message?.includes("image input") ||
      error.message?.includes("vision") ||
      (error.status === 404 && error.message?.includes("404"))
    ) {
      console.error("\n🖼️  VISION MODEL ERROR:");
      console.error(
        `   The model "${config.openrouter.model}" does not support image/vision input.`
      );
      console.error("   Please use a vision-capable model such as:");
      console.error("   - openai/gpt-4o (recommended)");
      console.error("   - openai/gpt-4-turbo");
      console.error("   - anthropic/claude-3-opus");
      console.error("   - anthropic/claude-3-sonnet");
      console.error("   - google/gemini-pro-vision");
      console.error(
        `\n   Update your OPENROUTER_MODEL environment variable or .env file.`
      );
      throw new Error(
        `Model ${config.openrouter.model} does not support vision/image input`
      );
    }
    throw error;
  }
}

// Check if error is a non-retryable error (quota, auth, etc.)
function isNonRetryableError(error: any): boolean {
  if (!error) return false;

  // Check for quota exceeded errors
  if (
    error.code === "insufficient_quota" ||
    error.type === "insufficient_quota"
  ) {
    return true;
  }

  // Check error message for quota-related keywords
  const errorMessage = error.message || String(error);
  if (errorMessage.includes("quota") || errorMessage.includes("billing")) {
    return true;
  }

  // Check for authentication errors
  if (
    errorMessage.includes("Invalid API key") ||
    errorMessage.includes("authentication")
  ) {
    return true;
  }

  // Check for vision model errors (model doesn't support images)
  if (
    errorMessage.includes("No endpoints found that support image input") ||
    errorMessage.includes("does not support vision") ||
    errorMessage.includes("image input")
  ) {
    return true;
  }

  // Check status code for quota errors
  if (error.status === 429 && error.code === "insufficient_quota") {
    return true;
  }

  return false;
}

// Retry wrapper for OpenAI calls
export async function analyzeImageWithRetry(
  imageUrl: string,
  systemPrompt: string,
  userPrompt: string,
  maxRetries: number = 3
): Promise<string> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      debugLog(
        `analyzeImageWithRetry: Attempt ${attempt + 1}/${maxRetries + 1}`
      );
      const result = await analyzeImage(imageUrl, systemPrompt, userPrompt);
      console.log(`✅ Successfully analyzed image on attempt ${attempt + 1}`);
      return result;
    } catch (error: any) {
      lastError = error instanceof Error ? error : new Error(String(error));

      debugLog(`analyzeImageWithRetry: Attempt ${attempt + 1} failed:`, {
        message: lastError.message,
        code: error?.code,
        type: error?.type,
        status: error?.status,
      });

      // Don't retry on non-retryable errors (quota, auth, etc.)
      if (isNonRetryableError(error)) {
        if (
          error.code === "insufficient_quota" ||
          error.type === "insufficient_quota" ||
          error.message?.includes("quota")
        ) {
          console.error("\n💳 OpenRouter Quota Exceeded!");
          console.error("   Your OpenRouter account has exceeded its quota.");
          console.error(
            "   Please check your billing and add credits: https://openrouter.ai/credits"
          );
          console.error("   This error will not resolve by retrying.\n");
        } else if (
          error.message?.includes("Invalid API key") ||
          error.message?.includes("authentication")
        ) {
          console.error("\n🔑 OpenRouter API Key Error!");
          console.error("   Your OpenRouter API key is invalid.");
          console.error(
            "   Please check your OPENROUTER_API_KEY environment variable."
          );
          console.error("   Get your API key at: https://openrouter.ai/keys\n");
        } else if (
          error.message?.includes(
            "No endpoints found that support image input"
          ) ||
          error.message?.includes("does not support vision")
        ) {
          // Vision model error - already handled in analyzeImage with detailed message
          // Just rethrow to stop retries
        }
        throw lastError;
      }

      // For rate limit errors (429 without quota), use longer delays
      const isRateLimit = error?.status === 429;
      const baseDelay = isRateLimit ? 5000 : 1000; // 5 seconds for rate limits, 1 second for other errors

      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        if (isRateLimit) {
          console.log(
            `⏳ Rate limit hit. Retry ${
              attempt + 1
            }/${maxRetries} after ${delay}ms...`
          );
        } else {
          console.log(
            `OpenAI retry ${attempt + 1}/${maxRetries} after ${delay}ms...`
          );
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  debugLog(`analyzeImageWithRetry: All ${maxRetries + 1} attempts failed`);
  throw lastError;
}
