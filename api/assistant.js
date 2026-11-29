import { GoogleGenerativeAI } from '@google/generative-ai';

const modelName = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const key = process.env.GEMINI_API_KEY;
const genAI = key ? new GoogleGenerativeAI(key) : null;

const generateDietPlan = async (
  age,
  gender,
  weight,
  height,
  goal,
  activityLevel
) => {
  if (!genAI) return "AI service is not configured. Please set up an API key.";
  try {
    const model = genAI.getGenerativeModel({ model: modelName });
    const prompt = `
      Act as a professional nutritionist and personal trainer. Create a daily diet plan summary for a user with the following stats:
      - Age: ${age}
      - Gender: ${gender}
      - Weight: ${weight}kg
      - Height: ${height}cm
      - Goal: ${goal}
      - Activity Level: ${activityLevel}

      Provide a calculated TDEE (Total Daily Energy Expenditure) estimation first.
      Then, provide a sample meal plan (Breakfast, Lunch, Dinner, Snacks) with approximate macro splits (Protein, Carbs, Fats).
      Start directly with the plan details. Do not include any introductory or concluding text.
      Format the output in clean Markdown.
    `;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    return text || "Failed to generate diet plan.";
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "Sorry, I couldn't generate a plan right now. Please check your connection or API key.";
  }
};

const analyzePosture = async (base64Image) => {
  if (!genAI) return "AI service is not configured. Please set up an API key.";
  try {
    const model = genAI.getGenerativeModel({ model: modelName });

    // Remove data:image/jpeg;base64, prefix if present for the API part
    const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, "");

    const imagePart = {
      inlineData: {
        data: cleanBase64,
        mimeType: "image/jpeg",
      },
    };

    const prompt = `Analyze this image for posture assessment.
    1. Identify any visible posture misalignments (e.g., forward head, rounded shoulders, pelvic tilt).
    2. Suggest 3 specific corrective exercises or stretches.
    3. Keep the advice professional, safe, and concise.
    If the image is not a person or unclear, politely ask for a better photo.
    Format in Markdown.`;

    const result = await model.generateContent([prompt, imagePart]);
    const response = await result.response;
    return response.text() || "Could not analyze image.";
  } catch (error) {
    console.error("Gemini Vision Error:", error);
    return "Error analyzing posture. Please try again.";
  }
};

const chatWithAI = async (message, context) => {
  if (!genAI) return "AI service is not configured. Please set up an API key.";
  try {
    const systemInstruction = "You are Ryven Smart Assistant, a highly knowledgeable and encouraging fitness coach. Detect the language of the user's message. If it is Turkish, reply in Turkish. If English, reply in English. Keep answers concise, practical, and motivating. If the user asks about medical advice, strictly advise them to see a doctor.";

    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction
    });

    const prompt = context
      ? `Context: ${context}\n\nUser Question: ${message}`
      : message;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    return response.text() || "I'm having trouble thinking right now.";
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    return "Connection error. Please try again.";
  }
};

const analyzeFoodImage = async (base64Image) => {
  if (!genAI) return null;
  try {
    const model = genAI.getGenerativeModel({ model: modelName });

    const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, "");

    const imagePart = {
      inlineData: {
        data: cleanBase64,
        mimeType: "image/jpeg",
      },
    };

    const prompt = `Analyze this food image. Estimate the calories and macronutrients (Protein, Carbs, Fat) for the entire portion shown.
    Return ONLY a valid JSON object with no markdown formatting or additional text.
    Format: { "name": "Food Name", "calories": number, "protein": number, "carbs": number, "fat": number }`;

    const result = await model.generateContent([prompt, imagePart]);
    const response = await result.response;
    const text = response.text() || "{}";

    const cleanedText = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleanedText);
  } catch (error) {
    console.error("Gemini Food Analysis Error:", error);
    return null;
  }
};

const operations = {
  diet: { run: generateDietPlan, fields: ['age', 'gender', 'weight', 'height', 'goal', 'activityLevel'] },
  posture: { run: analyzePosture, fields: ['image'] },
  chat: { run: chatWithAI, fields: ['message', 'context'] },
  food: { run: analyzeFoodImage, fields: ['image'] },
};

const textFields = new Set(['gender', 'goal', 'activityLevel', 'message', 'context']);
function validField(field, value) {
  if (field === 'image') {
    return typeof value === 'string' && value.length <= 3_500_000 &&
      /^(?:data:image\/\w+;base64,)?[a-zA-Z0-9+/]+={0,2}$/.test(value);
  }
  if (textFields.has(field)) return typeof value === 'string' && value.length <= 10_000;
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const idToken = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!idToken) return res.status(401).json({ error: 'Authentication required' });

  const firebaseKey = process.env.FIREBASE_WEB_API_KEY;
  if (!genAI || !firebaseKey) return res.status(503).json({ error: 'Assistant unavailable' });

  const { operation, input } = req.body ?? {};
  const action = Object.hasOwn(operations, operation) ? operations[operation] : undefined;
  if (!action || !input || !action.fields.every(field => validField(field, input[field]))) {
    return res.status(400).json({ error: 'Invalid assistant request' });
  }

  try {
    const identity = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(5000)
      }
    );
    if (identity.status === 400 || identity.status === 401) {
      return res.status(401).json({ error: 'Invalid Firebase session' });
    }
    if (!identity.ok) return res.status(503).json({ error: 'Authentication unavailable' });
    const { users } = await identity.json();
    if (!users?.[0]?.localId || users[0].disabled) {
      return res.status(401).json({ error: 'Invalid Firebase session' });
    }

    return res.status(200).json({ result: await action.run(...action.fields.map(field => input[field])) });
  } catch {
    return res.status(502).json({ error: 'Assistant request failed' });
  }
}
