import { SupportedLanguage } from '@shared/types';

export interface UiCopy {
  dir: 'ltr' | 'rtl';
  brand: string;
  heroTitle: string;
  heroSub: string;
  promptLabel: string;
  planBtn: string;
  planningBtn: string;
  demoBtn: string;
  editDetails: string;
  hideDetails: string;
  budgetLabel: string;
  dayLabel: string;
  startAreaLabel: string;
  adultsLabel: string;
  childrenLabel: string;
  eldersLabel: string;
  startTimeLabel: string;
  endTimeLabel: string;
  tabPlan: string;
  tabHow: string;
  tabPlaces: string;
  confirmQuestion: string;
  confirmBtn: string;
  confirmedTitle: string;
  rainQuestion: string;
  rainBtn: string;
  replanningBtn: string;
  customDisruption: string;
  confirmReplanBtn: string;
  replanConfirmed: string;
  copyWhatsApp: string;
  copiedWhatsApp: string;
  footerLeft: string;
  footerRight: string;
}

export const COPY: Record<SupportedLanguage, UiCopy> = {
  en: {
    dir: 'ltr',
    brand: 'Safar Peshawar',
    heroTitle: 'Plan your day in Peshawar',
    heroSub: 'Tell us your budget and who is coming. We compare two local plans and adjust if the weather changes.',
    promptLabel: 'What kind of day are you planning?',
    planBtn: 'Plan my day',
    planningBtn: 'Planning your day...',
    demoBtn: 'Try Rs 8,000 family demo',
    editDetails: 'Edit budget & group',
    hideDetails: 'Hide details',
    budgetLabel: 'Budget (PKR)',
    dayLabel: 'Day',
    startAreaLabel: 'Starting area',
    adultsLabel: 'Adults',
    childrenLabel: 'Children',
    eldersLabel: 'Elders (easy walk)',
    startTimeLabel: 'Start',
    endTimeLabel: 'End',
    tabPlan: 'Your plan',
    tabHow: 'How it decided',
    tabPlaces: 'Local places & offers',
    confirmQuestion: 'Ready to lock this plan?',
    confirmBtn: 'Confirm this plan',
    confirmedTitle: 'Plan confirmed',
    rainQuestion: 'Did plans change halfway through the day?',
    rainBtn: 'Simulate rain & early closure (12:45)',
    replanningBtn: 'Rebuilding afternoon...',
    customDisruption: 'Customize change',
    confirmReplanBtn: 'Confirm updated plan',
    replanConfirmed: 'Updated rain-safe plan confirmed',
    copyWhatsApp: 'Copy for WhatsApp',
    copiedWhatsApp: 'Copied for WhatsApp',
    footerLeft: 'Safar Peshawar · GDG Peshawar BuildSprint 2026',
    footerRight: 'Mock local data · Live weather via Open-Meteo',
  },
  ur: {
    dir: 'rtl',
    brand: 'سفر پشاور',
    heroTitle: 'پشاور میں اپنا دن پلان کریں',
    heroSub: 'اپنا بجٹ اور فیملی کی تفصیل بتائیں۔ ہم دو بہتر پلان بنائیں گے اور بارش ہونے پر فوراً بدل دیں گے۔',
    promptLabel: 'آپ کیسا دن گزارنا چاہتے ہیں؟',
    planBtn: 'میرا دن پلان کریں',
    planningBtn: 'پلان تیار ہو رہا ہے...',
    demoBtn: '8,000 روپے فیملی ڈیمو',
    editDetails: 'بجٹ اور افراد بدلیں',
    hideDetails: 'تفصیل چھپائیں',
    budgetLabel: 'بجٹ (روپے)',
    dayLabel: 'دن',
    startAreaLabel: 'شروع کا علاقہ',
    adultsLabel: 'بالغ',
    childrenLabel: 'بچے',
    eldersLabel: 'بزرگ (آسان چہل قدمی)',
    startTimeLabel: 'آغاز',
    endTimeLabel: 'اختتام',
    tabPlan: 'آپ کا پلان',
    tabHow: 'فیصلہ کیسے ہوا',
    tabPlaces: 'مقامی جگہیں اور آفرز',
    confirmQuestion: 'کیا یہ پلان پکا کریں؟',
    confirmBtn: 'پلان کنفرم کریں',
    confirmedTitle: 'پلان کنفرم ہو گیا',
    rainQuestion: 'اگر دوپہر کو بارش ہو یا کوئی جگہ بند ہو جائے؟',
    rainBtn: 'بارش اور جلد بندش ٹیسٹ کریں (12:45)',
    replanningBtn: 'نیا پلان بن رہا ہے...',
    customDisruption: 'تبدیلی خود سیٹ کریں',
    confirmReplanBtn: 'نیا پلان کنفرم کریں',
    replanConfirmed: 'بارش سے محفوظ نیا پلان کنفرم ہو گیا',
    copyWhatsApp: 'واٹس ایپ کے لیے کاپی کریں',
    copiedWhatsApp: 'کاپی ہو گیا',
    footerLeft: 'سفر پشاور · جی ڈی جی پشاور بلڈ سپرنٹ 2026',
    footerRight: 'فرضی مقامی ڈیٹا · لائیو موسم اوپن میٹیو سے',
  },
  ps: {
    dir: 'rtl',
    brand: 'سفر پېښور',
    heroTitle: 'په پېښور کې خپله ورځ پلان کړئ',
    heroSub: 'خپله بودیجه او د کورنۍ کسان وټاکئ. موږ دوه ښه پلانونه جوړوو او د باران په صورت کې یې بدلوو.',
    promptLabel: 'تاسو کومه ورځ پلان کوئ؟',
    planBtn: 'زما ورځ پلان کړه',
    planningBtn: 'پلان جوړیږي...',
    demoBtn: '۸۰۰۰ روپۍ کورنۍ ډیمو',
    editDetails: 'بودیجه او کسان بدل کړئ',
    hideDetails: 'تفصیل پټ کړئ',
    budgetLabel: 'بودیجه (روپۍ)',
    dayLabel: 'ورځ',
    startAreaLabel: 'د پیل سیمه',
    adultsLabel: 'لویان',
    childrenLabel: 'ماشومان',
    eldersLabel: 'مشران (آسان تګ)',
    startTimeLabel: 'پیل',
    endTimeLabel: 'پای',
    tabPlan: 'ستاسو پلان',
    tabHow: 'پرېکړه څنګه وشوه',
    tabPlaces: 'ځایونه او تخفیفونه',
    confirmQuestion: 'ایا دا پلان تایید کړو؟',
    confirmBtn: 'پلان تایید کړئ',
    confirmedTitle: 'پلان تایید شو',
    rainQuestion: 'که غرمه باران وشي یا یو ځای ژر وتړل شي؟',
    rainBtn: 'باران او ژر تړل ټیسټ کړئ (۱۲:۴۵)',
    replanningBtn: 'ماسپښین بیا پلان کیږي...',
    customDisruption: 'بدلون وټاکئ',
    confirmReplanBtn: 'نوی پلان تایید کړئ',
    replanConfirmed: 'د باران خوندي پلان تایید شو',
    copyWhatsApp: 'واټس اپ لپاره کاپي کړئ',
    copiedWhatsApp: 'کاپي شو',
    footerLeft: 'سفر پېښور · GDG Peshawar BuildSprint 2026',
    footerRight: 'فرضي سیمه ییز معلومات · ژوندۍ هوا Open-Meteo',
  },
};

export const OFFICIAL_PROMPTS: Record<SupportedLanguage, string> = {
  en: 'Family of 5 with Rs 8,000 for Saturday in Peshawar. Two young kids and a grandparent who cannot walk far.',
  ur: 'پانچ افراد کی فیملی، ہفتہ کو پشاور میں 8,000 روپے کا بجٹ۔ دو چھوٹے بچے اور دادا جان جو زیادہ پیدل نہیں چل سکتے۔',
  ps: 'د ۵ کسانو کورنۍ، شنبې ورځې لپاره په پېښور کې ۸۰۰۰ روپۍ. دوه ماشومان او نیکه چې ډېر مزل نشي کولی.',
};
