import { GoogleGenAI } from '@google/genai';

export interface PassRiskAnalysis {
  riskScore: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  recommendation: string;
  concerns: string[];
}

export async function analyzePassWithGemini(
  passType: 'MULTI_DAY' | 'VISITOR',
  details: {
    studentName: string;
    studentDept?: string;
    destinationOrAddress: string;
    reasonOrPurpose: string;
    datesOrSchedule: string;
    relationship?: string;
    visitorPhone?: string;
  }
): Promise<PassRiskAnalysis> {
  const apiKey = process.env.GEMINI_API_KEY || (typeof window !== 'undefined' && (window as unknown as { GEMINI_API_KEY?: string }).GEMINI_API_KEY);

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are a campus security and warden advisory AI for a premier collegiate institute.
Assess this ${passType === 'MULTI_DAY' ? 'multi-day student leave pass' : 'campus visitor entry request'}:
- Student: ${details.studentName} (${details.studentDept || 'General'})
- Destination / Visitor Address: ${details.destinationOrAddress}
- Purpose / Reason: ${details.reasonOrPurpose}
- Scheduled Dates / Times: ${details.datesOrSchedule}
${details.relationship ? `- Relationship: ${details.relationship}` : ''}

Provide an objective safety risk evaluation.
Respond STRICTLY with valid JSON in this format:
{
  "riskScore": "LOW" | "MEDIUM" | "HIGH",
  "summary": "1-2 sentence risk overview",
  "recommendation": "Approve" | "Approve with Parent Call" | "Flag for Investigation",
  "concerns": ["point 1", "point 2"]
}`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      });

      if (response.text) {
        const parsed = JSON.parse(response.text);
        return {
          riskScore: parsed.riskScore || 'LOW',
          summary: parsed.summary || 'Clear itinerary with normal parameters.',
          recommendation: parsed.recommendation || 'Approve',
          concerns: Array.isArray(parsed.concerns) ? parsed.concerns : [],
        };
      }
    } catch (err) {
      console.warn('Gemini API call failed, falling back to heuristic evaluation:', err);
    }
  }

  // Grounded heuristic evaluation fallback
  const reasonLower = (details.reasonOrPurpose || '').toLowerCase();
  const isHighRisk =
    reasonLower.includes('party') ||
    reasonLower.includes('urgent cash') ||
    reasonLower.includes('unauthorized') ||
    reasonLower.includes('unknown');

  const isMediumRisk =
    reasonLower.length < 8 ||
    details.destinationOrAddress.length < 5 ||
    (details.relationship && details.relationship.toLowerCase().includes('acquaintance'));

  if (isHighRisk) {
    return {
      riskScore: 'HIGH',
      summary: 'Reason contains ambiguous or non-standard activities requiring warden verification.',
      recommendation: 'Flag for Investigation',
      concerns: ['Destination address verification required', 'Direct telephonic contact with guardian recommended'],
    };
  }

  if (isMediumRisk) {
    return {
      riskScore: 'MEDIUM',
      summary: 'Standard request with minimal details provided. Parent contact is advised.',
      recommendation: 'Approve with Parent Call',
      concerns: ['Brief purpose statement', 'Confirm exact return transport timings'],
    };
  }

  return {
    riskScore: 'LOW',
    summary: 'Standard campus mobility request consistent with institutional safety policies.',
    recommendation: 'Approve',
    concerns: ['Standard curfew and hostel check-in rules apply upon return'],
  };
}
