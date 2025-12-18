# HoneyBook Challenge - Self-Learning LLM Solution

A TypeScript script that solves the HoneyBook image guessing challenge using an iterative learning approach with ChatGPT's vision API. The LLM continuously improves its performance by learning from feedback over multiple rounds.

## The Challenge

The challenge involves analyzing images and generating accurate guesses that match specific patterns or keywords. The script receives scores based on accuracy and uses this feedback to improve subsequent predictions.

## How the Solution Works

This implementation uses a self-improving LLM approach:

1. **Fetch Image**: Retrieves a new challenge image from the Supabase API
2. **Analyze & Guess**: GPT-4 Vision analyzes the image and generates a contextual guess
3. **Submit & Score**: Submits the guess to the server and receives a similarity score
4. **Learn from Feedback**: After 3 attempts, receives the expected answer and updates its strategy
5. **Iterate & Improve**: Continuously refines prompts and approach until reaching the target score threshold

The key innovation is the **iterative learning loop** - the LLM doesn't just make random guesses, it learns from both successes and failures to improve its understanding of what makes a good answer.

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy the example environment file and fill in your credentials:

```bash
cp .env.example .env
```

Edit `.env` with your actual values:

- `OPENROUTER_API_KEY`: Your OpenRouter API key
- `SUPABASE_API_KEY`: The Supabase anon key from the API
- `SUPABASE_AUTH_TOKEN`: Your Supabase auth bearer token
- `SCORE_THRESHOLD`: Target score to stop submitting (default: 90)
- `MAX_ROUNDS`: Maximum rounds before stopping (default: 100)

### 3. Run the Script

Development mode (with ts-node):

```bash
npm run dev
```

Or build and run:

```bash
npm run build
npm start
```

## Project Structure

```
├── src/
│   ├── main.ts           # Main orchestration loop
│   ├── config.ts         # Configuration and environment vars
│   ├── types.ts          # TypeScript interfaces
│   ├── server-client.ts  # Supabase API client
│   ├── llm-client.ts     # OpenAI API client
│   └── prompt-manager.ts # Prompt engineering and learning
├── package.json
├── tsconfig.json
└── .env.example
```

## The Learning Mechanism

The solution employs an adaptive learning strategy that improves over time:

1. **Few-shot Learning**: Accumulates examples of successful and failed guesses, using them as training data for future predictions
2. **Pattern Recognition**: Analyzes common failure modes (e.g., responses too long, missing critical keywords) and adjusts accordingly
3. **Prompt Evolution**: Continuously refines the system prompt based on observed patterns and feedback
4. **History-based Optimization**: Maintains a performance history to identify what strategies work best

This approach allows the LLM to progressively understand the challenge requirements without hard-coded rules, making it adaptable to different types of images and scoring criteria.

## Why This Approach?

Instead of using traditional computer vision or pre-trained classifiers, this solution leverages the power of modern LLMs to:

- **Understand Context**: GPT-4 Vision can interpret images holistically, understanding both visual and semantic meaning
- **Self-Improve**: The iterative feedback loop allows the model to learn what the challenge expects without manual tuning
- **Adapt Dynamically**: No hardcoded rules means the solution can handle varied image types and scoring criteria

This demonstrates how LLMs can solve novel challenges through observation and iteration, similar to human learning.
