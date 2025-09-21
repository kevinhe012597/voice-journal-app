import OpenAI from "openai";

// the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Configure model with environment variable fallback
const MODEL = process.env.OPENAI_MODEL || "gpt-5";

export interface SummarizedEvent {
  events: string[];
  originalLength: number;
  summarizedLength: number;
}

export class OpenAIService {
  /**
   * Synthesizes spoken content into concise bullet points of key events
   */
  static async synthesizeKeyEvents(spokenText: string): Promise<SummarizedEvent> {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error('OpenAI API key not configured');
    }

    try {
      const prompt = `You are an expert at synthesizing spoken journal entries into concise, actionable bullet points. 

Take the following spoken text and extract the key events, activities, and important moments. Convert them into short, clear bullet points that capture the essence of what happened, not just verbatim what was said.

Guidelines:
- Focus on concrete actions, events, and outcomes
- Remove filler words, "um"s, repetitions, and conversational padding
- Combine related activities into single bullet points when appropriate
- Use active voice and clear, journal-style language
- Each bullet should be 3-15 words maximum
- Return 1-5 bullet points depending on content richness
- Maintain chronological order when possible

Spoken text: "${spokenText}"

Respond with JSON in this exact format:
{
  "events": ["bullet point 1", "bullet point 2", "bullet point 3"]
}`;

      const response = await openai.chat.completions.create({
        model: MODEL, // the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      });

      const result = JSON.parse(response.choices[0].message.content || '{"events": []}');
      
      // Defensive parsing - ensure events is an array of strings
      const events = Array.isArray(result.events) 
        ? result.events.filter((event: any) => typeof event === 'string' && event.trim().length > 0)
        : [];
      
      return {
        events,
        originalLength: spokenText.length,
        summarizedLength: events.join(' ').length
      };
    } catch (error) {
      console.error('OpenAI synthesis error:', error);
      throw new Error('Failed to synthesize key events: ' + (error as Error).message);
    }
  }

  /**
   * Alternative method for when OpenAI is not available - basic text cleaning
   */
  static fallbackSynthesis(spokenText: string): SummarizedEvent {
    // Basic text processing as fallback
    const cleaned = spokenText
      .replace(/\b(um|uh|like|you know|so|and then)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    
    const events = cleaned.split(/[.!?]+/)
      .map(sentence => sentence.trim())
      .filter(sentence => sentence.length > 5)
      .map(sentence => {
        // Remove "I" prefixes and clean up
        const withoutPrefix = sentence.replace(/^(I|I'm|I was|I went|I did)\s+/i, '');
        const capitalized = withoutPrefix.charAt(0).toUpperCase() + withoutPrefix.slice(1);
        
        // Trim to 3-15 words to match OpenAI behavior
        const words = capitalized.split(' ');
        if (words.length > 15) {
          return words.slice(0, 15).join(' ');
        }
        return capitalized;
      })
      .filter(event => event.split(' ').length >= 3) // Ensure at least 3 words
      .slice(0, 5); // Limit to 5 events max

    return {
      events,
      originalLength: spokenText.length,
      summarizedLength: events.join(' ').length
    };
  }
}