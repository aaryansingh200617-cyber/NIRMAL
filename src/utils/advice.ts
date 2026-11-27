/**
 * Deterministic, rule-based guidance. It classifies severity before any AI call,
 * powers the app when the AI is unavailable, and never needs a network.
 */
import type { AdvisorOutput } from '../../supabase/functions/_shared/ai.ts';
import type { Activity, Audience, EnvironmentSnapshot, Language, Preferences, Sensitivity, SeverityLevel } from '../types';
import { cpcbSubIndex } from './aqi/cpcb';
import { categoryFor } from './aqi/categories';
import { fmtHour, hourIn } from './format';

export interface Profile { audience: Audience; activity: Activity; sensitivities: Sensitivity[] }
export type Rating = 'good' | 'caution' | 'limit' | 'avoid';
export type ActivityKey = 'jogging' | 'play' | 'commute' | 'outdoorWork' | 'ventilate';
export interface ActivityVerdict { key: ActivityKey; title: string; rating: Rating; advice: string; why: string }

const pick = (lang: Language, en: string, hi: string) => (lang === 'hi' ? hi : en);

export const isSensitive = (p: Pick<Profile, 'audience' | 'sensitivities'>) =>
  p.audience === 'child' || p.audience === 'senior' || p.sensitivities.length > 0;

/** Sensitive people are treated one step more cautiously. Good air stays good. */
export function effectiveLevel(level: SeverityLevel, p: Pick<Profile, 'audience' | 'sensitivities'>): SeverityLevel {
  return (level > 0 && isSensitive(p) ? Math.min(5, level + 1) : level) as SeverityLevel;
}

export const RATING_LABEL: Record<Rating, { en: string; hi: string }> = {
  good: { en: 'Suitable', hi: 'ठीक है' },
  caution: { en: 'Take care', hi: 'सावधानी रखें' },
  limit: { en: 'Limit', hi: 'कम करें' },
  avoid: { en: 'Postpone', hi: 'टालें' },
};

const ORDER: Rating[] = ['good', 'caution', 'limit', 'avoid'];
const worst = (a: Rating, b: Rating) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

export function activityVerdicts(
  level: SeverityLevel,
  profile: Profile,
  weather: { temperature: number | null; humidity: number | null } | null,
  lang: Language,
): ActivityVerdict[] {
  const l = effectiveLevel(level, profile);
  const by = (map: Rating[]) => map[l]!;
  const t = weather?.temperature ?? null;
  const heat: Rating = t == null ? 'good' : t >= 42 ? 'avoid' : t >= 38 ? 'limit' : t >= 34 ? 'caution' : 'good';
  const heatNote = heat === 'good' ? '' : pick(lang, ' Heat adds strain, so drink water and rest in shade.', ' गर्मी से थकान बढ़ती है, इसलिए पानी पिएँ और छाया में आराम करें।');
  const airWhy = [
    pick(lang, 'Outdoor pollution is low right now, so normal activity adds little extra exposure.', 'अभी बाहरी प्रदूषण कम है, इसलिए सामान्य गतिविधि से अतिरिक्त संपर्क कम होता है।'),
    pick(lang, 'Pollution is slightly raised; harder breathing draws in more of it.', 'प्रदूषण थोड़ा बढ़ा है; तेज़ साँस लेने से यह अधिक अंदर जाता है।'),
    pick(lang, 'Pollution is elevated, and exercise increases how much you inhale.', 'प्रदूषण बढ़ा हुआ है और व्यायाम से आप इसे अधिक मात्रा में साँस में लेते हैं।'),
    pick(lang, 'Pollution is high, so less time and effort outdoors lowers the amount inhaled.', 'प्रदूषण अधिक है, इसलिए बाहर कम समय और कम मेहनत से साँस में जाने वाली मात्रा घटती है।'),
    pick(lang, 'Pollution is very high; prolonged outdoor effort means a large inhaled dose.', 'प्रदूषण बहुत अधिक है; बाहर देर तक मेहनत से बड़ी मात्रा साँस में जाती है।'),
    pick(lang, 'Pollution is at the most severe level; even short hard effort matters.', 'प्रदूषण सबसे गंभीर स्तर पर है; थोड़ी देर की कड़ी मेहनत भी मायने रखती है।'),
  ][l]!;

  const make = (key: ActivityKey, title: string, rating: Rating, advice: Record<Rating, string>, why = airWhy, useHeat = true): ActivityVerdict => {
    const r = useHeat ? worst(rating, heat) : rating;
    return { key, title, rating: r, advice: advice[r], why: why + (useHeat ? heatNote : '') };
  };

  return [
    make('jogging', pick(lang, 'Jogging and exercise', 'जॉगिंग और व्यायाम'), by(['good', 'caution', 'caution', 'limit', 'avoid', 'avoid']), {
      good: pick(lang, 'Exercise outdoors as usual.', 'हमेशा की तरह बाहर व्यायाम करें।'),
      caution: pick(lang, 'Keep it moderate and choose a route away from busy roads.', 'हल्का-मध्यम व्यायाम करें और व्यस्त सड़कों से दूर रहें।'),
      limit: pick(lang, 'Shorten the session or move your workout indoors.', 'समय घटाएँ या व्यायाम घर के अंदर करें।'),
      avoid: pick(lang, 'Postpone outdoor exercise; try light indoor activity.', 'बाहरी व्यायाम टालें; घर के अंदर हल्की गतिविधि करें।'),
    }),
    make('play', pick(lang, "Children's outdoor play", 'बच्चों का बाहर खेलना'),
      ORDER[Math.min(3, Math.max(0, effectiveLevel(level, { audience: 'child', sensitivities: profile.sensitivities }) - 1))]!, {
      good: pick(lang, 'Outdoor play is fine.', 'बाहर खेलना ठीक है।'),
      caution: pick(lang, 'Allow shorter, calmer play and watch for coughing.', 'खेल थोड़ा छोटा और शांत रखें, खाँसी पर ध्यान दें।'),
      limit: pick(lang, 'Prefer indoor play; keep outdoor time brief.', 'घर के अंदर खेलना बेहतर है; बाहर कम समय रहें।'),
      avoid: pick(lang, 'Keep play indoors for now.', 'अभी खेल घर के अंदर ही रखें।'),
    }, pick(lang, 'Children breathe more air for their body size and their lungs are still developing.', 'बच्चे शरीर के आकार के हिसाब से अधिक हवा लेते हैं और उनके फेफड़े विकसित हो रहे होते हैं।')),
    make('commute', pick(lang, 'Commuting', 'आना-जाना'), by(['good', 'good', 'caution', 'caution', 'limit', 'limit']), {
      good: pick(lang, 'Walk, cycle or use public transport as you like.', 'पैदल, साइकिल या सार्वजनिक परिवहन से जाएँ।'),
      caution: pick(lang, 'Prefer public transport and quieter streets.', 'सार्वजनिक परिवहन और कम भीड़ वाली सड़कें चुनें।'),
      limit: pick(lang, 'Use metro, bus or a closed vehicle for longer trips; wear a well-fitted N95-type mask if walking.', 'लंबी यात्रा के लिए मेट्रो, बस या बंद वाहन लें; पैदल चलें तो ठीक से फिट होने वाला N95 जैसा मास्क पहनें।'),
      avoid: pick(lang, 'Postpone non-essential travel.', 'गैर-ज़रूरी यात्रा टालें।'),
    }, pick(lang, 'Traffic corridors usually add to what you breathe. Route suggestions are estimates, not guaranteed clean routes.', 'ट्रैफ़िक वाले रास्तों पर आम तौर पर अधिक प्रदूषण मिलता है। रास्ते के सुझाव अनुमान हैं, साफ़ हवा की गारंटी नहीं।')),
    make('outdoorWork', pick(lang, 'Outdoor work', 'बाहर का काम'), by(['good', 'caution', 'caution', 'limit', 'limit', 'avoid']), {
      good: pick(lang, 'Work as usual.', 'हमेशा की तरह काम करें।'),
      caution: pick(lang, 'Take regular breaks away from traffic and dust.', 'ट्रैफ़िक और धूल से दूर नियमित विराम लें।'),
      limit: pick(lang, 'Wear a well-fitted N95-type mask, rotate heavy tasks and take breaks indoors.', 'ठीक से फिट होने वाला N95 जैसा मास्क पहनें, भारी काम बारी-बारी से करें और अंदर विराम लें।'),
      avoid: pick(lang, 'Ask to defer heavy outdoor work; if unavoidable, minimise duration and use a respirator.', 'भारी बाहरी काम टालने को कहें; ज़रूरी हो तो समय कम रखें और रेस्पिरेटर पहनें।'),
    }),
    make('ventilate', pick(lang, 'Opening windows', 'खिड़कियाँ खोलना'), (['good', 'good', 'caution', 'limit', 'avoid', 'avoid'] as Rating[])[level]!, {
      good: pick(lang, 'Air your home freely.', 'घर को खुलकर हवादार रखें।'),
      caution: pick(lang, 'Air out in short bursts.', 'थोड़ी-थोड़ी देर के लिए हवा आने दें।'),
      limit: pick(lang, 'Keep windows mostly closed; ventilate briefly when cooking.', 'खिड़कियाँ ज़्यादातर बंद रखें; खाना बनाते समय थोड़ी देर हवा निकालें।'),
      avoid: pick(lang, 'Keep windows closed except to clear cooking smoke; use an exhaust fan.', 'रसोई का धुआँ निकालने के अलावा खिड़कियाँ बंद रखें; एग्ज़ॉस्ट फ़ैन चलाएँ।'),
    }, pick(lang, 'Open windows let outdoor particles in, but closed rooms also build up indoor pollutants.', 'खुली खिड़कियों से बाहरी कण अंदर आते हैं, पर बंद कमरों में अंदर का प्रदूषण भी जमा होता है।'), false),
  ];
}

export function healthRisk(level: SeverityLevel, profile: Profile, lang: Language) {
  const l = effectiveLevel(level, profile);
  const title = [
    ['Low concern', 'कम चिंता'], ['Mild concern', 'हल्की चिंता'], ['Moderate concern', 'मध्यम चिंता'],
    ['High concern', 'अधिक चिंता'], ['Very high concern', 'बहुत अधिक चिंता'], ['Severe concern', 'गंभीर चिंता'],
  ][l]!;
  const raised = l !== level;
  return {
    level: l,
    title: pick(lang, title[0]!, title[1]!),
    detail: raised
      ? pick(lang, 'Raised one step because your profile includes someone more sensitive to pollution.', 'आपकी प्रोफ़ाइल में अधिक संवेदनशील व्यक्ति होने के कारण एक स्तर बढ़ाया गया है।')
      : pick(lang, 'General public-health guidance for this air quality level.', 'इस वायु गुणवत्ता स्तर के लिए सामान्य सार्वजनिक स्वास्थ्य सलाह।'),
  };
}

export function ruleAdvice(snapshot: EnvironmentSnapshot, prefs: Pick<Preferences, 'audience' | 'activity' | 'sensitivities' | 'language'>): AdvisorOutput | null {
  const r = snapshot.reading;
  if (!r?.category) return null;
  const lang = prefs.language;
  const level = r.category.level;
  const l = effectiveLevel(level, prefs);
  const high = l >= 3;
  const mid = l >= 2;
  const v = activityVerdicts(level, prefs, snapshot.weather, lang);
  const mine = { jogging: 'jogging', walking: 'jogging', general: 'commute', commuting: 'commute', 'outdoor-work': 'outdoorWork', 'outdoor-play': 'play' }[prefs.activity] as ActivityKey;
  const main = v.find((x) => x.key === mine)!;
  const t = (en: string, hi: string) => pick(lang, en, hi);
  const item = (a: [string, string], w: [string, string]) => ({ action: t(...a), why: t(...w) });

  const health = [
    mid
      ? item(['Reduce long or strenuous time outdoors.', 'बाहर लंबा या मेहनत वाला समय घटाएँ।'], ['Outdoor pollution is elevated; less prolonged exposure limits how much you inhale.', 'बाहरी प्रदूषण बढ़ा है; कम देर तक संपर्क से साँस में जाने वाली मात्रा सीमित होती है।'])
      : item(['Carry on with normal routines.', 'सामान्य दिनचर्या जारी रखें।'], ['Pollution is currently at a lower level.', 'प्रदूषण अभी निचले स्तर पर है।']),
    ...(high ? [item(['Wear a well-fitted N95-type mask outdoors.', 'बाहर ठीक से फिट होने वाला N95 जैसा मास्क पहनें।'], ['A good seal filters many particles, though it does not remove gases or all exposure.', 'अच्छी फिटिंग कई कणों को रोकती है, पर गैसों या पूरे संपर्क को नहीं रोकती।'])] : []),
    item(['Watch for cough, wheeze, breathlessness or chest discomfort, and seek medical advice if they occur.', 'खाँसी, घरघराहट, साँस फूलना या सीने में तकलीफ़ पर ध्यान दें और होने पर डॉक्टर से सलाह लें।'], ['Symptoms matter more than any index number; severe breathing trouble or chest pain needs urgent care.', 'किसी सूचकांक से ज़्यादा लक्षण मायने रखते हैं; गंभीर साँस की तकलीफ़ या सीने में दर्द में तुरंत इलाज लें।']),
    ...(prefs.sensitivities.includes('asthma-lung') && mid ? [item(['Keep prescribed reliever medicine handy and follow your doctor’s action plan.', 'डॉक्टर की बताई राहत दवा पास रखें और उनकी योजना का पालन करें।'], ['Polluted air can trigger symptoms in people with airway conditions.', 'प्रदूषित हवा साँस की समस्या वाले लोगों में लक्षण बढ़ा सकती है।'])] : []),
  ];
  const indoor = [
    mid
      ? item(['Keep windows closed during polluted hours and air out briefly when levels fall.', 'प्रदूषित घंटों में खिड़कियाँ बंद रखें और स्तर घटने पर थोड़ी देर खोलें।'], ['This slows outdoor particles entering while still letting stale air out.', 'इससे बाहरी कण कम अंदर आते हैं और बासी हवा भी निकलती है।'])
      : item(['Open windows to air your rooms.', 'कमरों में हवा के लिए खिड़कियाँ खोलें।'], ['Cleaner outdoor air helps dilute indoor pollutants.', 'साफ़ बाहरी हवा अंदर के प्रदूषण को पतला करती है।']),
    item(['Use an exhaust fan or chimney while cooking.', 'खाना बनाते समय एग्ज़ॉस्ट फ़ैन या चिमनी चलाएँ।'], ['Cooking is a common source of indoor particles and gases.', 'खाना बनाना घर के अंदर कणों और गैसों का आम स्रोत है।']),
    mid
      ? item(['Run a HEPA purifier in the room you use most, if you have one.', 'अगर HEPA प्यूरीफ़ायर है तो सबसे ज़्यादा इस्तेमाल वाले कमरे में चलाएँ।'], ['HEPA filtration lowers indoor particle levels but does not remove all pollutants.', 'HEPA फ़िल्टर अंदर के कण घटाता है, पर सभी प्रदूषक नहीं हटाता।'])
      : item(['Wet-mop floors and surfaces.', 'फ़र्श और सतहों पर गीला पोछा लगाएँ।'], ['It picks up dust instead of throwing it back into the air.', 'इससे धूल हवा में उड़ने के बजाय साफ़ होती है।']),
  ];
  const green = [
    mid
      ? item(['Take the metro or bus, or share a ride, for longer trips.', 'लंबी यात्रा के लिए मेट्रो, बस या साझा सवारी लें।'], ['Fewer private vehicle trips mean lower emissions per traveller.', 'निजी वाहन की कम यात्राओं से प्रति यात्री उत्सर्जन घटता है।'])
      : item(['Walk or cycle for short trips.', 'छोटी दूरी पैदल या साइकिल से तय करें।'], ['It avoids tailpipe emissions and adds physical activity while air is better.', 'इससे धुआँ नहीं निकलता और बेहतर हवा में व्यायाम भी होता है।']),
    item(['Combine errands into one trip.', 'कई काम एक ही चक्कर में निपटाएँ।'], ['Less driving and fewer cold starts reduce fuel use.', 'कम ड्राइविंग से ईंधन की खपत घटती है।']),
    item(['Do not burn waste or leaves; use municipal collection or composting.', 'कचरा या पत्ते न जलाएँ; नगर निगम संग्रह या खाद का उपयोग करें।'], ['Open burning releases smoke right where people breathe.', 'खुले में जलाने से धुआँ ठीक वहीं फैलता है जहाँ लोग साँस लेते हैं।']),
  ];

  const limits: string[] = [];
  if (r.illustrative) limits.push(t('Illustrative sample data, not live.', 'यह नमूना डेटा है, लाइव नहीं।'));
  if (r.sourceKind === 'model') limits.push(t('This is a model estimate over a wide area, not a measurement from your street.', 'यह बड़े क्षेत्र का मॉडल अनुमान है, आपकी गली का माप नहीं।'));
  if (r.distanceKm != null) limits.push(t(`The station is about ${r.distanceKm} km away; conditions near you may differ.`, `स्टेशन लगभग ${r.distanceKm} किमी दूर है; आपके पास स्थिति अलग हो सकती है।`));
  if (r.missing.length) limits.push(`${t('Not available', 'उपलब्ध नहीं')}: ${r.missing.map((m) => m.toUpperCase().replace('PM25', 'PM2.5')).join(', ')}.`);

  const place = snapshot.location.name;
  return {
    air_quality_summary: t(
      `Air quality in ${place} is ${r.category.label.toLowerCase()} (${r.aqi}). ${r.category.meaning}`,
      `${place} में वायु गुणवत्ता: ${r.aqi} (${HI_CATEGORY[r.category.label] ?? r.category.label})।`,
    ),
    health_precautions: health,
    outdoor_activity_advice: `${main.title}: ${main.advice} ${main.why}`,
    indoor_recommendations: indoor,
    sustainable_alternatives: green,
    data_limitations: limits,
  };
}

export const HI_CATEGORY: Record<string, string> = {
  Good: 'अच्छी', Satisfactory: 'संतोषजनक', 'Moderately polluted': 'मध्यम प्रदूषित', Poor: 'खराब', 'Very poor': 'बहुत खराब', Severe: 'गंभीर',
  Moderate: 'मध्यम', 'Unhealthy for sensitive groups': 'संवेदनशील लोगों के लिए अस्वास्थ्यकर', Unhealthy: 'अस्वास्थ्यकर',
  'Very unhealthy': 'बहुत अस्वास्थ्यकर', Hazardous: 'खतरनाक', Fair: 'ठीक-ठाक', 'Extremely poor': 'अत्यंत खराब',
};

/* ------------------------------------------------------------ outlook ----- */
export interface HourWindow {
  time: string;
  pm25: number;
  temperature: number | null;
  rainChance: number | null;
  /** Indicative band from the single-hour PM2.5 value; not an official AQI. */
  band: SeverityLevel;
  score: number;
}

export const indicativeBand = (pm25: number): SeverityLevel => categoryFor(cpcbSubIndex('pm25', pm25) ?? 0, 'cpcb').level;

/** Upcoming hours with forecast PM2.5 and weather, in time order. */
export function upcomingHours(s: EnvironmentSnapshot, hours = 24, now = Date.now()): HourWindow[] {
  const weather = new Map(s.weatherHours.map((w) => [Date.parse(w.time), w]));
  return s.series
    .filter((p) => Date.parse(p.time) > now - 3_600_000 && Date.parse(p.time) <= now + hours * 3_600_000 && p.pm25 != null)
    .map((p) => {
      const w = weather.get(Date.parse(p.time));
      const temperature = w?.temperature ?? null;
      const rainChance = w?.rainChance ?? null;
      const heat = temperature != null && temperature > 32 ? (temperature - 32) * 8 : 0;
      const cold = temperature != null && temperature < 8 ? (8 - temperature) * 4 : 0;
      const rain = rainChance != null && rainChance > 50 ? 40 : 0;
      return { time: p.time, pm25: Math.round(p.pm25!), temperature, rainChance, band: indicativeBand(p.pm25!), score: p.pm25! + heat + cold + rain };
    });
}

/** The lowest-scoring waking hours (05:00-22:00) in the next 24 hours. */
export function bestWindows(s: EnvironmentSnapshot, count = 3, now = Date.now()): HourWindow[] {
  const tz = s.location.timezone;
  return upcomingHours(s, 24, now)
    .filter((h) => { const x = hourIn(h.time, tz); return x >= 5 && x <= 22; })
    .sort((a, b) => a.score - b.score)
    .slice(0, count)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

export const windowLabel = (w: HourWindow, tz?: string) => fmtHour(w.time, tz, true);
