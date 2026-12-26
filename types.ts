
export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'achievement';
  createdAt: string;
  read: boolean;
}



export interface User {
  id: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  photoUrl?: string;
}





export interface PRCalcResult {
  reps: number;
  weight: number;
  oneRepMax: number;
}




export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  weight?: number;
  lastWeight?: number;
  completed: boolean;
  completedAt?: string;
  performedReps?: string;
  videoUrl?: string;
  description?: string;
}

export interface WorkoutDay {
  id: string;
  title: string;
  exercises: Exercise[];
}

export interface MacroNutrients {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  fiber: number;
}

export interface DietMeal {
  id: string;
  title: string;
  description: string;
  macros: MacroNutrients;
  completed: boolean;
}

export interface PreSetDietPlan {
  id: string;
  title: string;
  description: string;
  meals: DietMeal[];
  totalMacros: MacroNutrients;
}

export type Language = 'en' | 'tr';

export interface AppSettings {
  classicLayout?: boolean;
  autoHideNavigation?: boolean;
  language: Language;
  theme: 'light' | 'dark' | 'system';
  palette?: 'system' | 'rose' | 'ocean' | 'forest' | 'lavender' | 'turquoise' | 'amber' | 'coral' | 'slate';
}


// --- CHATBOT & HISTORY TYPES ---

export type ChatRole = 'user' | 'model';

export interface ChatMessage {
  role: ChatRole;
  text: string;
  timestamp: Date;
}

export interface HistoryEvent {
  id: string;
  date: string;
  type: 'workout';
  title: string;
  details?: string;
}

export type ViewState = 'dashboard' | 'calculator' | 'settings' | 'profile' | 'about' | 'test' | 'workout' | 'nutrition' | 'posture' | 'progress' | 'notes' | 'app' | 'duyuru' | 'notifications';


export interface ExerciseLogEntry {
  date: string;
  weight: number;
  reps: string;
}


export type ExerciseHistory = Record<string, ExerciseLogEntry[]>;

export interface StickyNote {
  id: string;
  title: string;
  text: string;
  createdAt: string;
  color: string;
  pinned?: boolean;
  tone?: string;
  kind?: 'text' | 'checklist';
  items?: { id: string; text: string; done: boolean }[];
}
