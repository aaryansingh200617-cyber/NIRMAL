/** Interface strings. To add a language: add it to LANGUAGES and give it a dictionary. */
import type { Language } from '../types';

export const LANGUAGES: { code: Language; label: string; speech: string }[] = [
  { code: 'en', label: 'English', speech: 'en-IN' },
  { code: 'hi', label: 'हिन्दी', speech: 'hi-IN' },
];

const en = {
  'nav.overview': 'Overview', 'nav.air': 'Air Quality', 'nav.assistant': 'AI Assistant', 'nav.indoor': 'Indoor Air',
  'nav.planner': 'Daily Planner', 'nav.map': 'Pollution Map', 'nav.family': 'Family Center', 'nav.learn': 'Learn & Explore',
  'nav.impact': 'My Impact', 'nav.settings': 'Settings', 'nav.more': 'More',
  disclaimer: 'General environmental guidance, not medical advice. No action fully prevents exposure.',
  'chat.title': 'AI Assistant', 'chat.placeholder': 'Ask about your air, plans or protection…', 'chat.send': 'Send',
  'chat.clear': 'Clear history', 'chat.thinking': 'Checking current data…', 'chat.voice': 'Speak your question',
  'chat.empty': 'Ask anything about the air around you. I check current data before answering.',
  'chat.p1': 'Is it okay to jog now?', 'chat.p2': 'How do I protect my children today?',
  'chat.p3': 'When is the best time to go outside?', 'chat.p4': 'What is PM2.5?',
};
export type StringKey = keyof typeof en;

const hi: Record<StringKey, string> = {
  'nav.overview': 'सारांश', 'nav.air': 'वायु गुणवत्ता', 'nav.assistant': 'AI सहायक', 'nav.indoor': 'घर की हवा',
  'nav.planner': 'दैनिक योजना', 'nav.map': 'प्रदूषण मानचित्र', 'nav.family': 'परिवार केंद्र', 'nav.learn': 'सीखें',
  'nav.impact': 'मेरा योगदान', 'nav.settings': 'सेटिंग्स', 'nav.more': 'और',
  disclaimer: 'यह सामान्य पर्यावरण सलाह है, चिकित्सकीय सलाह नहीं। कोई भी उपाय संपर्क को पूरी तरह नहीं रोकता।',
  'chat.title': 'AI सहायक', 'chat.placeholder': 'हवा, योजना या बचाव के बारे में पूछें…', 'chat.send': 'भेजें',
  'chat.clear': 'इतिहास मिटाएँ', 'chat.thinking': 'ताज़ा डेटा देख रहा हूँ…', 'chat.voice': 'बोलकर पूछें',
  'chat.empty': 'अपने आसपास की हवा के बारे में कुछ भी पूछें। जवाब देने से पहले मैं ताज़ा डेटा देखता हूँ।',
  'chat.p1': 'क्या अभी जॉगिंग करना ठीक है?', 'chat.p2': 'आज बच्चों को कैसे बचाऊँ?',
  'chat.p3': 'बाहर जाने का सबसे अच्छा समय कब है?', 'chat.p4': 'PM2.5 क्या है?',
};

const DICT: Record<Language, Record<StringKey, string>> = { en, hi };
export const translate = (lang: Language, key: StringKey) => DICT[lang][key] ?? en[key];
