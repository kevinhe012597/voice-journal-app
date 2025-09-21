// Text processing pipeline for converting speech to formatted bullet journal entries

export interface ProcessedText {
  bullets: string[];
  dateHeader: string;
  synthesized?: boolean;
  originalLength?: number;
  summarizedLength?: number;
}

export interface SynthesisResult {
  events: string[];
  originalLength: number;
  summarizedLength: number;
  fallback?: boolean;
  error?: string;
}

export class TextProcessor {
  // Splitter regex for breaking speech into bullet points
  private static SPLITTER_REGEX = /\.(?:\s|$)|;|(?:,?\s*(?:and then|then)\s+)/i;

  // Prefixes to remove from bullets
  private static PREFIXES_TO_REMOVE = [
    /^I\s+/i,
    /^I'm\s+/i, 
    /^I\s+went\s+and\s+/i,
    /^I\s+had\s+/i,
    /^I\s+was\s+/i,
    /^I\s+did\s+/i,
    /^then\s+I\s+/i,
    /^and\s+I\s+/i,
    /^so\s+I\s+/i,
    /^after\s+that\s+I\s+/i
  ];

  /**
   * Formats current date as M.D.YYYY (no leading zeros)
   */
  static formatDateHeader(): string {
    const today = new Date();
    return `${today.getMonth() + 1}.${today.getDate()}.${today.getFullYear()}`;
  }

  /**
   * Splits speech text into individual bullet points
   */
  static splitIntoBullets(text: string): string[] {
    return text
      .split(this.SPLITTER_REGEX)
      .map(bullet => bullet.trim())
      .filter(bullet => bullet.length > 0);
  }

  /**
   * Cleans a single bullet point
   */
  static cleanBullet(bullet: string): string {
    let cleaned = bullet.trim();
    
    // Remove prefixes
    for (const prefix of this.PREFIXES_TO_REMOVE) {
      cleaned = cleaned.replace(prefix, '');
    }
    
    // Capitalize first letter
    if (cleaned.length > 0) {
      cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
    
    // Remove trailing punctuation
    cleaned = cleaned.replace(/[.!?]+$/, '');
    
    return cleaned.trim();
  }

  /**
   * Processes speech text into formatted bullets (legacy method for basic processing)
   */
  static processText(speechText: string): ProcessedText {
    const dateHeader = this.formatDateHeader();
    const rawBullets = this.splitIntoBullets(speechText);
    const bullets = rawBullets
      .map(bullet => this.cleanBullet(bullet))
      .filter(bullet => bullet.length > 0)
      .map(bullet => `- ${bullet}`);

    return {
      bullets,
      dateHeader,
      synthesized: false
    };
  }

  /**
   * Synthesizes speech text using OpenAI to extract key events
   */
  static async synthesizeText(speechText: string): Promise<ProcessedText> {
    const dateHeader = this.formatDateHeader();
    
    try {
      const response = await fetch('/api/synthesize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: speechText }),
      });

      if (!response.ok) {
        throw new Error(`Synthesis failed: ${response.statusText}`);
      }

      const result: SynthesisResult = await response.json();
      
      const bullets = result.events
        .filter(event => event && event.trim().length > 0)
        .map(event => `- ${event.trim()}`);

      return {
        bullets,
        dateHeader,
        synthesized: !result.fallback, // Honor server fallback flag
        originalLength: result.originalLength,
        summarizedLength: result.summarizedLength
      };
    } catch (error) {
      console.error('Synthesis failed, falling back to basic processing:', error);
      
      // Fallback to basic processing
      return this.processText(speechText);
    }
  }

  /**
   * Checks if date header already exists in journal content
   */
  static hasDateHeader(journalContent: string, dateHeader: string): boolean {
    const lines = journalContent.split('\n');
    return lines.some(line => line.trim() === dateHeader);
  }

  /**
   * Appends new bullets to journal content, handling date headers properly
   */
  static appendToJournal(currentContent: string, newBullets: string[]): string {
    if (newBullets.length === 0) return currentContent;

    const dateHeader = this.formatDateHeader();
    const hasDate = this.hasDateHeader(currentContent, dateHeader);
    
    let result = currentContent.trim();
    
    if (!hasDate) {
      // Add date header if it doesn't exist
      if (result.length > 0) {
        result += '\n\n';
      }
      result += dateHeader + '\n';
    } else if (result.length > 0 && !result.endsWith('\n')) {
      // Ensure we have a newline before adding bullets
      result += '\n';
    }
    
    // Add the new bullets
    result += newBullets.join('\n');
    
    return result;
  }
}

// LocalStorage persistence
export class JournalStorage {
  private static STORAGE_KEY = 'stt_journal_v1';

  static save(content: string): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, content);
    } catch (error) {
      console.error('Failed to save journal to localStorage:', error);
    }
  }

  static load(): string {
    try {
      return localStorage.getItem(this.STORAGE_KEY) || '';
    } catch (error) {
      console.error('Failed to load journal from localStorage:', error);
      return '';
    }
  }

  static clear(): void {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
    } catch (error) {
      console.error('Failed to clear journal from localStorage:', error);
    }
  }
}