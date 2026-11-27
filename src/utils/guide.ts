/** Rule-based chat answers used when the AI is not configured or fails. */
import type { EnvironmentSnapshot, Language, Preferences } from '../types';
import { activityVerdicts, bestWindows, HI_CATEGORY, RATING_LABEL, ruleAdvice, windowLabel, type ActivityKey } from './advice';
import { POLLUTANTS, STANDARD_SHORT } from './aqi/categories';
import { fmtDateTime } from './format';

const TERMS: { match: RegExp; en: string; hi: string }[] = [
  { match: /pm\s?2\.?5|fine particle|महीन कण/i, en: `PM2.5: ${POLLUTANTS.pm25.about} Common sources: ${POLLUTANTS.pm25.sources}`, hi: 'PM2.5: 2.5 माइक्रोमीटर या उससे छोटे कण, जो फेफड़ों में गहराई तक जा सकते हैं। स्रोत: वाहन का धुआँ, पराली और कचरा जलाना, उद्योग और रसोई का धुआँ।' },
  { match: /pm\s?10|coarse|धूल/i, en: `PM10: ${POLLUTANTS.pm10.about} Common sources: ${POLLUTANTS.pm10.sources}`, hi: 'PM10: 10 माइक्रोमीटर या उससे छोटे कण, जो नाक, गले और साँस की नली में जलन करते हैं। स्रोत: सड़क और निर्माण की धूल।' },
  { match: /ozone|\bo3\b|ओज़ोन|ओजोन/i, en: `Ozone: ${POLLUTANTS.o3.about}`, hi: 'ओज़ोन: धूप में वाहनों और उद्योगों की गैसों से बनने वाली गैस, जो अक्सर धूप वाली दोपहर में बढ़ती है।' },
  { match: /smog|स्मॉग|धुंध/i, en: 'Smog is a haze of particles and gases. In north Indian winters, calm winds and cool air near the ground trap smoke and dust, so pollution builds up.', hi: 'स्मॉग कणों और गैसों की धुंध है। सर्दियों में धीमी हवा और ज़मीन के पास ठंडी परत धुएँ और धूल को रोक लेती है।' },
  { match: /what is (the )?(aqi|air quality index)|aqi (क्या|kya)|वायु गुणवत्ता सूचकांक क्या/i, en: 'The Air Quality Index turns several pollutant readings into one number with a category. In India’s method each pollutant gets a sub-index and the highest one becomes the AQI.', hi: 'वायु गुणवत्ता सूचकांक (AQI) कई प्रदूषकों के माप को एक संख्या और श्रेणी में बदलता है। भारतीय पद्धति में हर प्रदूषक का उप-सूचकांक बनता है और सबसे बड़ा वाला AQI होता है।' },
];

export function guideReply(question: string, s: EnvironmentSnapshot | null, prefs: Preferences, lang: Language) {
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const followUps = lang === 'hi'
    ? ['क्या अभी जॉगिंग करना ठीक है?', 'बच्चों के लिए क्या सावधानी रखें?', 'PM2.5 क्या है?']
    : ['Is it okay to jog now?', 'How do I protect my children today?', 'What is PM2.5?'];
  const definitional = /what('?s| is| are| does)|explain|meaning|क्या है|क्या होता|समझा/i.test(question) && !/\bnow\b|\bhere\b|today|आज|अभी|यहाँ/i.test(question);
  const term = definitional ? TERMS.find((x) => x.match.test(question)) : undefined;
  if (term) return { reply: lang === 'hi' ? term.hi : term.en, followUps };

  const r = s?.reading;
  if (!s || !r?.category) {
    return {
      reply: t(
        'I could not get current air data for this location, so I will not quote any readings. Try again shortly or search for a nearby city. As general guidance, check conditions before hard outdoor exercise and follow your doctor’s advice if you have a health condition.',
        'इस स्थान का ताज़ा वायु डेटा नहीं मिल सका, इसलिए मैं कोई माप नहीं बताऊँगा। थोड़ी देर बाद कोशिश करें या पास का शहर खोजें। सामान्य सलाह: बाहर कड़ा व्यायाम करने से पहले स्थिति देखें और कोई बीमारी हो तो डॉक्टर की सलाह मानें।',
      ),
      followUps,
    };
  }
  const header = t(
    `${s.location.name}: ${STANDARD_SHORT[r.standard]} ${r.aqi} (${r.category.label}). Source: ${r.sourceLabel}, ${fmtDateTime(r.timestamp, s.location.timezone)}.`,
    `${s.location.name}: ${STANDARD_SHORT[r.standard]} ${r.aqi} (${HI_CATEGORY[r.category.label] ?? r.category.label})। स्रोत: ${r.sourceLabel}, ${fmtDateTime(r.timestamp, s.location.timezone)}।`,
  );
  const q = question.toLowerCase();
  const verdicts = activityVerdicts(r.category.level, prefs, s.weather, lang);
  const say = (key: ActivityKey, profile?: Preferences) => {
    const v = (profile ? activityVerdicts(r.category!.level, profile, s.weather, lang) : verdicts).find((x) => x.key === key)!;
    return `${v.title} — ${RATING_LABEL[v.rating][lang]}. ${v.advice} ${v.why}`;
  };
  const lines: string[] = [header, ''];
  if (/best time|when|कब|समय/.test(q)) {
    const w = bestWindows(s);
    lines.push(
      w.length
        ? `${t('Lowest forecast PM2.5 in daytime hours over the next day (model forecast):', 'अगले एक दिन में दिन के समय सबसे कम अनुमानित PM2.5 (मॉडल पूर्वानुमान):')}\n${w.map((x) => `• ${windowLabel(x, s.location.timezone)} — ${x.pm25} µg/m³`).join('\n')}`
        : t('No hourly forecast is available, so I cannot suggest a time.', 'घंटेवार पूर्वानुमान उपलब्ध नहीं है, इसलिए समय नहीं बता सकता।'),
    );
  } else if (/jog|run|exercise|workout|walk|gym|जॉगिंग|दौड़|व्यायाम|टहल/.test(q)) lines.push(say('jogging'));
  else if (/child|kid|school|play|baby|बच्च|स्कूल|खेल/.test(q)) lines.push(say('play', { ...prefs, audience: 'child' }));
  else if (/elder|senior|parent|grand|बुज़ुर्ग|बुजुर्ग|दादा|नानी/.test(q))
    lines.push(say('jogging', { ...prefs, audience: 'senior' }), t('Keep routine medicines at hand and check on symptoms.', 'ज़रूरी दवाएँ पास रखें और लक्षणों पर नज़र रखें।'));
  else if (/commut|travel|office|bike|cycle|drive|route|यात्रा|ऑफिस|दफ़्तर|रास्त/.test(q)) lines.push(say('commute'));
  else if (/window|ventilat|indoor|home|purifier|खिड़की|घर|प्यूरीफ/.test(q)) {
    lines.push(say('ventilate'), ...ruleAdvice(s, prefs)!.indoor_recommendations.map((i) => `• ${i.action} ${i.why}`));
  } else {
    const a = ruleAdvice(s, { ...prefs, language: lang })!;
    lines.push(...a.health_precautions.slice(0, 3).map((i) => `• ${i.action} ${i.why}`));
  }
  lines.push('', t('General guidance, not medical advice.', 'यह सामान्य सलाह है, चिकित्सकीय सलाह नहीं।'));
  return { reply: lines.join('\n'), followUps };
}
