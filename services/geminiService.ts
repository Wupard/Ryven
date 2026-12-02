import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { auth } from './firebase';

type FoodAnalysis = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

async function assistant<T>(operation: string, input: object, fallback: T): Promise<T> {
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return fallback;
    if (Capacitor.getPlatform() === 'android') {
      const response = await CapacitorHttp.post({
        url: 'https://www.wupard.xyz/Ryven/api/assistant',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        data: { operation, input },
      });
      return response.status >= 200 && response.status < 300 ? response.data?.result ?? fallback : fallback;
    }
    const response = await fetch(`${import.meta.env.BASE_URL}api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ operation, input })
    });
    if (!response.ok) return fallback;
    const { result } = await response.json();
    return result ?? fallback;
  } catch {
    return fallback;
  }
}

export const generateDietPlan = (
  age: number,
  gender: string,
  weight: number,
  height: number,
  goal: string,
  activityLevel: string
) => assistant('diet', { age, gender, weight, height, goal, activityLevel },
  "Sorry, I couldn't generate a plan right now.");

export const analyzePosture = (image: string) =>
  assistant('posture', { image }, 'Error analyzing posture. Please try again.');

export const chatWithAI = (message: string, context = '') =>
  assistant('chat', { message, context }, 'Connection error. Please try again.');

export const analyzeFoodImage = (image: string) =>
  assistant<FoodAnalysis | null>('food', { image }, null);
