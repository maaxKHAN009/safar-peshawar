import { SupportedLanguage } from '@shared/types';

export interface UiCopy {
  dir: 'ltr' | 'rtl';
  brand: string;
  heroTitle: string;
  heroLead: string;
  runTestBtn: string;
  planCustomBtn: string;
  planningLabel: string;
  promptLabel: string;
  budgetLabel: string;
  dayLabel: string;
  startZoneLabel: string;
  adultsLabel: string;
  childrenLabel: string;
  seniorsLabel: string;
  startTimeLabel: string;
  endTimeLabel: string;
  tabPlans: string;
  tabReplan: string;
  tabTrace: string;
  tabData: string;
  approvePlanA: string;
  approvePlanB: string;
  approvedBanner: string;
  disruptionTitle: string;
  triggerOfficialTestBtn: string;
  replanningLabel: string;
  approveReplanBtn: string;
  replanApprovedBanner: string;
  footerLeft: string;
  footerRight: string;
}

export const COPY: Record<SupportedLanguage, UiCopy> = {
  en: {
    dir: 'ltr',
    brand: 'Safar Peshawar',
    heroTitle: 'Plan a day in Peshawar.',
    heroLead:
      'Multi-step AI agent that checks local hours, travel times, Bogo offers, and live weather, compares two routes, and replans midday.',
    runTestBtn: 'Run Rs 8,000 Family Test',
    planCustomBtn: 'Plan Custom Day',
    planningLabel: 'Agent running tools...',
    promptLabel: 'Describe your Peshawar day (English, Urdu, or Pashto)',
    budgetLabel: 'Budget (PKR)',
    dayLabel: 'Day of week',
    startZoneLabel: 'Starting area',
    adultsLabel: 'Adults',
    childrenLabel: 'Young children',
    seniorsLabel: 'Elders (low walk)',
    startTimeLabel: 'Start time',
    endTimeLabel: 'End time',
    tabPlans: 'Compare Plans',
    tabReplan: 'Midday Replan',
    tabTrace: 'Agent Trace',
    tabData: 'Mock Data (24 Venues)',
    approvePlanA: 'Approve & Lock Plan A',
    approvePlanB: 'Approve & Lock Plan B',
    approvedBanner: 'Plan locked by human approval. Ready for midday disruption test.',
    disruptionTitle: 'Midday Disruption & Live Replan Console',
    triggerOfficialTestBtn: 'Trigger Midday Rain + Early Venue Closure (12:45)',
    replanningLabel: 'Rebuilding afternoon...',
    approveReplanBtn: 'Approve Updated Afternoon',
    replanApprovedBanner: 'Updated rain-safe afternoon approved and locked.',
    footerLeft: 'GDG Peshawar BuildSprint 2026 — Category 4: AI Agents for Local Experiences',
    footerRight: 'Mock local data only — Weather via Open-Meteo — Vertex AI Agent Platform',
  },
  ur: {
    dir: 'rtl',
    brand: 'سفر پشاور',
    heroTitle: 'پشاور میں اپنا دن ترتیب دیں۔',
    heroLead:
      'ملٹی اسٹیپ اے آئی ایجنٹ جو پشاور کے مقامات، اوقات، مقامی آفرز اور موسم چیک کر کے دو مکمل پلان بناتا اور بارش میں ری پلان کرتا ہے۔',
    runTestBtn: 'فیملی آف 5 (8,000 روپے) ٹیسٹ چلائیں',
    planCustomBtn: 'اپنا دن پلان کریں',
    planningLabel: 'ایجنٹ ٹولز چلا رہا ہے...',
    promptLabel: 'پشاور کے دن کی تفصیل لکھیں (اردو، پشتو یا انگریزی)',
    budgetLabel: 'بجٹ (روپے)',
    dayLabel: 'دن',
    startZoneLabel: 'شروع کا علاقہ',
    adultsLabel: 'بالغ افراد',
    childrenLabel: 'چھوٹے بچے',
    seniorsLabel: 'بزرگ (کم پیدل چلنا)',
    startTimeLabel: 'آغاز کا وقت',
    endTimeLabel: 'اختتام کا وقت',
    tabPlans: 'دونوں پلان کا موازنہ',
    tabReplan: 'دوپہر کا ری پلان',
    tabTrace: 'ایجنٹ کے مراحل',
    tabData: 'مقامی ڈیٹا (24 مقامات)',
    approvePlanA: 'پلان A منظور کریں',
    approvePlanB: 'پلان B منظور کریں',
    approvedBanner: 'پلان منظور ہو گیا۔ اب دوپہر کی بارش اور بندش کا ٹیسٹ چلائیں۔',
    disruptionTitle: 'دوپہر کی تبدیلی اور لائیو ری پلان',
    triggerOfficialTestBtn: 'دوپہر 12:45 پر بارش اور اگلی جگہ جلد بند ہونے کا ٹیسٹ',
    replanningLabel: 'دوپہر کا نیا پلان بن رہا ہے...',
    approveReplanBtn: 'نیا پلان منظور کریں',
    replanApprovedBanner: 'بارش سے محفوظ نیا پلان منظور ہو گیا ہے۔',
    footerLeft: 'جی ڈی جی پشاور بلڈ سپرنٹ 2026 — کیٹیگری 4: لوکل ایکسپیریئنسز ایجنٹ',
    footerRight: 'فرضی مقامی ڈیٹا — اوپن میٹیو لائیو موسم — ورٹیکس اے آئی',
  },
  ps: {
    dir: 'rtl',
    brand: 'سفر پېښور',
    heroTitle: 'په پېښور کې خپله ورځ پلان کړئ.',
    heroLead:
      'ځیرک ایجنټ چې د پېښور سیمه ییز ځایونه، وختونه، تخفیفونه او ژوندۍ هوا ګوري، دوه بشپړ پلانونه پرتله کوي او په باران کې یې بدلوي.',
    runTestBtn: 'د ۵ کسانو کورنۍ (۸۰۰۰ روپۍ) ټیسټ',
    planCustomBtn: 'خپل پلان جوړ کړئ',
    planningLabel: 'ایجنټ وسیلې کاروي...',
    promptLabel: 'د پېښور ورځې غوښتنه ولیکئ (پښتو، اردو یا انګلیسي)',
    budgetLabel: 'بودیجه (روپۍ)',
    dayLabel: 'ورځ',
    startZoneLabel: 'د پیل سیمه',
    adultsLabel: 'لویان',
    childrenLabel: 'ماشومان',
    seniorsLabel: 'مشر (لږ تګ راتګ)',
    startTimeLabel: 'د پیل وخت',
    endTimeLabel: 'د پای وخت',
    tabPlans: 'د پلانونو پرتله',
    tabReplan: 'د غرمې بیا پلان',
    tabTrace: 'د ایجنټ ګامونه',
    tabData: 'سیمه ییز معلومات (۲۴ ځایونه)',
    approvePlanA: 'پلان A تایید کړئ',
    approvePlanB: 'پلان B تایید کړئ',
    approvedBanner: 'پلان تایید شو. اوس د غرمې باران او ژر تړلو ټیسټ وچلوئ.',
    disruptionTitle: 'د غرمې بدلون او ژوندی بیا پلان',
    triggerOfficialTestBtn: 'په ۱۲:۴۵ باران او د بل ځای ژر تړل ټیسټ کړئ',
    replanningLabel: 'ماسپښین بیا پلان کیږي...',
    approveReplanBtn: 'نوی پلان تایید کړئ',
    replanApprovedBanner: 'د باران خوندي نوی پلان تایید او خوندي شو.',
    footerLeft: 'GDG Peshawar BuildSprint 2026 — څلورمه برخه: سیمه ییزې تجربې',
    footerRight: 'فرضي سیمه ییز معلومات — Open-Meteo هوا — Vertex AI',
  },
};

export const OFFICIAL_PROMPTS: Record<SupportedLanguage, string> = {
  en: 'A family of five has Rs 8,000 for Saturday in Peshawar. Two are young children, and a grandparent cannot walk far. Build two complete timed plans around local businesses and offers.',
  ur: 'پانچ افراد کی فیملی کے پاس ہفتہ کے دن پشاور گھومنے کے لیے 8,000 روپے ہیں۔ دو چھوٹے بچے ہیں اور دادا جان زیادہ پیدل نہیں چل سکتے۔ مقامی آفرز کے ساتھ دو مکمل پلان بنائیں۔',
  ps: 'د پینځو کسانو یوه کورنۍ د شنبې ورځې لپاره په پېښور کې ۸۰۰۰ روپۍ لري. دوه واړه ماشومان دي او نیکه ډېر مزل نشي کولی. د سیمه ییزو تخفیفونو سره دوه بشپړ پلانونه جوړ کړئ.',
};
