import { config } from "./config.js";
import {
  getIncompleteAttempt,
  submitGuess,
  withRetry,
  NoIncompleteAttemptError,
  assignNewPrompt,
} from "./server-client.js";
import { analyzeImageWithRetry, testOpenAIConnection } from "./llm-client.js";
import { PromptManager } from "./prompt-manager.js";
import type { AttemptResult, RoundResult } from "./types.js";

async function runSubmissionsLoop(): Promise<void> {
  console.log("🚀 Starting LLM Image Analysis Training Loop");
  console.log(`📊 Target score threshold: ${config.scoreThreshold}`);
  console.log(`🔄 Max rounds: ${config.maxRounds}`);
  console.log("-------------------------------------------\n");

  // Test OpenAI connection first
  const testResult = await testOpenAIConnection();
  if (!testResult.success) {
    console.error("\n❌ Cannot proceed: OpenAI API test failed.");
    console.error("   Please fix the issue above before continuing.\n");
    process.exit(1);
  }

  const promptManager = new PromptManager();
  let roundNumber = 0;
  let overallBestScore = 0;

  while (roundNumber < config.maxRounds) {
    roundNumber++;
    console.log(`\n📷 Round ${roundNumber}`);
    console.log("=".repeat(40));

    try {
      // Step 1: Get a new image
      console.log("📥 Fetching new image...");
      let attemptData: Awaited<ReturnType<typeof getIncompleteAttempt>>;
      try {
        attemptData = await getIncompleteAttempt();
      } catch (error) {
        if (error instanceof NoIncompleteAttemptError) {
          console.log(
            "⏳ No incomplete attempts available. Requesting new challenge..."
          );
          // Request a new challenge instead of skipping
          try {
            attemptData = await withRetry(() => assignNewPrompt());
            console.log("✅ New challenge assigned!");
          } catch (assignError) {
            console.error("❌ Failed to assign new challenge:", assignError);
            continue; // Skip to next round if assignment fails
          }
        } else {
          // For other errors, use retry logic
          attemptData = await withRetry(() => getIncompleteAttempt());
        }
      }

      // Debug: Log the normalized response
      if (process.env.DEBUG === "1" || process.env.DEBUG === "true") {
        console.log(
          "[DEBUG] Normalized attemptData:",
          JSON.stringify(attemptData, null, 2)
        );
      }

      const imageUrl = attemptData.imageUrl;
      console.log(`🖼️  Image URL: ${imageUrl}`);
      if (attemptData.attemptId) {
        console.log(`🆔 Attempt ID: ${attemptData.attemptId}`);
      }

      const attempts: AttemptResult[] = [];
      let expectedResult = "";
      let maxAttemptsReached = false;

      // Load existing attempts if any
      if (
        attemptData.existingAttempts &&
        attemptData.existingAttempts.length > 0
      ) {
        attempts.push(
          ...attemptData.existingAttempts.map((att) => ({
            attemptNumber: att.attemptNumber,
            guess: att.guess,
            score: att.score,
            imageUrl,
          }))
        );
        console.log(`📋 Loaded ${attempts.length} existing attempt(s)`);
      }

      // Check if all attempts are already done
      if (attempts.length >= config.maxAttemptsPerImage) {
        console.log(
          `⚠️  All ${config.maxAttemptsPerImage} attempts already completed for this image. Skipping to next round.`
        );
        continue; // Skip to next round
      }

      // Step 2: Run remaining attempts for this image
      const startAttemptNumber = attempts.length + 1;
      for (
        let attemptNumber = startAttemptNumber;
        attemptNumber <= config.maxAttemptsPerImage;
        attemptNumber++
      ) {
        console.log(
          `\n  🎯 Attempt ${attemptNumber}/${config.maxAttemptsPerImage}`
        );

        // Analyze image with LLM
        console.log("  🤖 Analyzing image with LLM...");
        const systemPrompt = promptManager.getSystemPrompt();
        const userPrompt = promptManager.getUserPrompt();

        const guess = await analyzeImageWithRetry(
          imageUrl,
          systemPrompt,
          userPrompt
        );
        console.log(`  💬 Guess: "${guess}"`);

        // Submit guess to server
        console.log("  📤 Submitting guess...");
        const submitResult = await withRetry(() => submitGuess(guess));

        console.log(`  📊 Score: ${submitResult.score}`);

        attempts.push({
          attemptNumber,
          guess,
          score: submitResult.score,
          imageUrl,
        });

        // Check if max attempts reached
        if (submitResult.maxAttemptsReached) {
          maxAttemptsReached = true;
          expectedResult = submitResult.expectedResult || "";
          console.log(`  ✅ Expected result: "${expectedResult}"`);
          break;
        }
      }

      // Step 3: Process round results
      if (maxAttemptsReached && expectedResult) {
        const scores = attempts.map((a) => a.score);
        const bestScore = Math.max(...scores);
        const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;

        const roundResult: RoundResult = {
          roundNumber,
          imageUrl,
          attempts,
          expectedResult,
          bestScore,
          averageScore,
        };

        // Update prompts based on feedback
        promptManager.updatePrompts(roundResult);

        console.log(`\n  📈 Round Summary:`);
        console.log(`     Best score: ${bestScore}`);
        console.log(`     Average score: ${averageScore.toFixed(1)}`);
        console.log(`     Expected: "${expectedResult}"`);

        // Track overall best score
        if (bestScore > overallBestScore) {
          overallBestScore = bestScore;
        }

        // Check if we've reached the threshold
        if (bestScore >= config.scoreThreshold) {
          console.log(
            `\n🎉 SUCCESS! Reached score threshold of ${config.scoreThreshold}!`
          );
          console.log(`   Final best score: ${bestScore}`);
          break;
        }
      }

      // Log current stats
      const stats = promptManager.getStats();
      console.log(
        `\n📊 Overall Stats: Rounds: ${
          stats.totalRounds
        }, Avg: ${stats.avgScore.toFixed(1)}, Best: ${overallBestScore}`
      );
    } catch (error: any) {
      console.error(`\n❌ Error in round ${roundNumber}:`, error);

      const errorMessage = error?.message || String(error);

      // Check if it's a quota error - exit the loop since retrying won't help
      if (
        error?.code === "insufficient_quota" ||
        error?.type === "insufficient_quota" ||
        errorMessage.includes("quota")
      ) {
        console.error("\n🛑 Stopping training loop due to quota exceeded.");
        console.error(
          "   Please add credits to your OpenRouter account and try again."
        );
        break; // Exit the loop instead of continuing
      }

      // Check if it's a vision model error - exit the loop since retrying won't help
      if (
        errorMessage.includes("does not support vision") ||
        errorMessage.includes("No endpoints found that support image input") ||
        errorMessage.includes("image input")
      ) {
        console.error(
          "\n🛑 Stopping training loop due to vision model incompatibility."
        );
        console.error("   The selected model does not support image analysis.");
        console.error(
          "   Please update OPENROUTER_MODEL in your .env file to a vision-capable model."
        );
        break; // Exit the loop instead of continuing
      }

      // Continue to next round for other errors
    }
  }

  // Final summary
  console.log("\n" + "=".repeat(50));
  console.log("🏁 Training Complete");
  console.log("=".repeat(50));

  const finalStats = promptManager.getStats();
  console.log(`Total rounds: ${finalStats.totalRounds}`);
  console.log(`Average score: ${finalStats.avgScore.toFixed(2)}`);
  console.log(`Best score achieved: ${overallBestScore}`);
  console.log(`Target threshold: ${config.scoreThreshold}`);
  console.log(
    `Success: ${overallBestScore >= config.scoreThreshold ? "YES ✅" : "NO ❌"}`
  );

  // Log recent examples learned
  const examples = promptManager.getRecentExamples();
  if (examples.length > 0) {
    console.log("\n📚 Recent examples learned:");
    examples.slice(-5).forEach((ex) => {
      console.log(`   "${ex.guess}" → "${ex.expected}" (score: ${ex.score})`);
    });
  }
}

// Run the main function
runSubmissionsLoop().catch(console.error);
