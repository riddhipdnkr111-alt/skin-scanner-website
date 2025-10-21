
import { GoogleGenAI, Type } from "@google/genai";
import { SkinAnalysisResponse } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable is not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const analysisSchema = {
    type: Type.OBJECT,
    properties: {
        skinTone: {
            type: Type.OBJECT,
            properties: {
                score: { type: Type.NUMBER, description: "Score from 1 (very light/even) to 10 (very dark/uneven)" },
                description: { type: Type.STRING, description: "Brief description of skin tone." }
            },
            required: ["score", "description"]
        },
        pores: {
            type: Type.OBJECT,
            properties: {
                score: { type: Type.NUMBER, description: "Score from 1 (not visible) to 10 (very visible/large)" },
                description: { type: Type.STRING, description: "Brief description of pore visibility." }
            },
             required: ["score", "description"]
        },
        acne: {
            type: Type.OBJECT,
            properties: {
                score: { type: Type.NUMBER, description: "Score from 1 (none) to 10 (severe)" },
                description: { type: Type.STRING, description: "Brief description of acne presence." }
            },
             required: ["score", "description"]
        },
        wrinkles: {
            type: Type.OBJECT,
            properties: {
                score: { type: Type.NUMBER, description: "Score from 1 (none) to 10 (deep/numerous)" },
                description: { type: Type.STRING, description: "Brief description of wrinkle severity." }
            },
             required: ["score", "description"]
        }
    },
    required: ["skinTone", "pores", "acne", "wrinkles"]
};

const recommendationsSchema = {
    type: Type.OBJECT,
    properties: {
        products: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING, description: "Name of the suggested product." },
                    type: { type: Type.STRING, description: "Type of product (e.g., Cleanser, Moisturizer)." },
                    reason: { type: Type.STRING, description: "Reason for recommending this product." }
                },
                required: ["name", "type", "reason"]
            }
        },
        routine: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    step: { type: Type.NUMBER, description: "Step number in the routine." },
                    action: { type: Type.STRING, description: "Action to perform (e.g., 'Apply a gentle cleanser')." },
                    time: { type: Type.STRING, description: "'Morning' or 'Evening'." }
                },
                required: ["step", "action", "time"]
            }
        }
    },
    required: ["products", "routine"]
};

const responseSchema = {
    type: Type.OBJECT,
    properties: {
        analysis: analysisSchema,
        recommendations: recommendationsSchema
    },
    required: ["analysis", "recommendations"]
};


export const analyzeSkin = async (base64Image: string): Promise<SkinAnalysisResponse> => {
  try {
    const imagePart = {
      inlineData: {
        mimeType: 'image/jpeg',
        data: base64Image,
      },
    };

    const textPart = {
      text: `Analyze this close-up image of human skin. Provide a detailed analysis of skin tone, pore visibility, acne presence, and wrinkle severity. For each category, provide a score from 1 (best) to 10 (worst) and a brief description.
Also, suggest 3 personalized skincare products and a simple morning and evening routine based on your analysis. Return the result in the specified JSON format. Be professional, encouraging, and helpful in your descriptions.`,
    };
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [imagePart, textPart] },
      config: {
        responseMimeType: 'application/json',
        responseSchema: responseSchema,
        temperature: 0.2,
      },
    });
    
    const jsonString = response.text.trim();
    return JSON.parse(jsonString) as SkinAnalysisResponse;

  } catch (error) {
    console.error("Error analyzing skin with Gemini API:", error);
    throw new Error("Failed to analyze skin. Please try again.");
  }
};
