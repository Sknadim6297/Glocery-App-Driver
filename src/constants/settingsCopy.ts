import type { AppLanguageId, PartnerGuideline, RecentAlert } from '@/constants/appSettings';
import type { SupportCategory, SupportFaq } from '@/constants/supportDemo';

type SettingsHubCopy = {
  title: string;
  intro: string;
  profileLabel: string;
  profileHint: string;
  notificationsLabel: string;
  notificationsHint: string;
  languageLabel: string;
  languageHint: string;
  supportLabel: string;
  supportHint: string;
  faqLabel: string;
  faqHint: string;
};

type NotificationsCopy = {
  title: string;
  intro: string;
  prefsTitle: string;
  newOrdersLabel: string;
  newOrdersHint: string;
  dutyLabel: string;
  dutyHint: string;
  earningsLabel: string;
  earningsHint: string;
  soundLabel: string;
  soundHint: string;
  vibrationLabel: string;
  vibrationHint: string;
  systemTitle: string;
  systemBody: string;
  openSystem: string;
  systemOpened: string;
  systemFailed: string;
  recentTitle: string;
  recentEmpty: string;
  saved: string;
};

type LanguageCopy = {
  title: string;
  intro: string;
  applied: string;
  previewTitle: string;
  previewBody: string;
};

type SupportCopy = {
  screenTitle: string;
  heroEyebrow: string;
  heroTitle: string;
  heroBody: string;
  deskHours: string;
  response: string;
  callSupport: string;
  numberUnavailable: string;
  faqs: string;
  callUnavailableHint: string;
  dialerFailed: string;
  quickHelp: string;
  raiseTitle: string;
  raiseBody: string;
  requestTopics: string[];
  ticketNoted: (topic: string) => string;
  commonQuestions: string;
  showAll: string;
  topicsCount: (count: number) => string;
  appSettings: string;
  recentRequests: string;
  noRequests: string;
};

type FaqCopy = {
  screenTitle: string;
  introTitle: string;
  introBody: string;
  guidelinesTitle: string;
  questionsTitle: string;
};

type SettingsBundle = {
  hub: SettingsHubCopy;
  notifications: NotificationsCopy;
  language: LanguageCopy;
  support: SupportCopy;
  faq: FaqCopy;
  categories: SupportCategory[];
  faqs: SupportFaq[];
  guidelines: PartnerGuideline[];
  sampleAlerts: RecentAlert[];
};

const EN: SettingsBundle = {
  hub: {
    title: 'Settings',
    intro: 'Manage alerts, language, profile and partner help from one place.',
    profileLabel: 'Profile',
    profileHint: 'Partner identity and logout',
    notificationsLabel: 'Notifications',
    notificationsHint: 'Order, duty and earnings alerts',
    languageLabel: 'Language',
    languageHint: 'App language',
    supportLabel: 'Help & support',
    supportHint: 'Desk hours and requests',
    faqLabel: 'FAQs & guidelines',
    faqHint: 'Duty and delivery guidance',
  },
  notifications: {
    title: 'Notifications',
    intro: 'Choose which partner alerts you receive on this device.',
    prefsTitle: 'Alert preferences',
    newOrdersLabel: 'New order alerts',
    newOrdersHint: 'Incoming offers while you are checked in',
    dutyLabel: 'Duty reminders',
    dutyHint: 'Check-in and shift tips',
    earningsLabel: 'Earnings updates',
    earningsHint: 'Payout and invoice tips',
    soundLabel: 'Alert sound',
    soundHint: 'Play chime with new order alerts',
    vibrationLabel: 'Vibration',
    vibrationHint: 'Vibrate with new order alerts',
    systemTitle: 'Device permission',
    systemBody: 'System notification permission is managed in your phone settings.',
    openSystem: 'Open system settings',
    systemOpened: 'Opened device settings.',
    systemFailed: 'Could not open device settings on this device.',
    recentTitle: 'Recent alerts',
    recentEmpty: 'No recent alerts match your current preferences.',
    saved: 'Preference saved on this device.',
  },
  language: {
    title: 'Language',
    intro: 'Choose the language used for Settings, Help and FAQs on this device.',
    applied: 'Language updated.',
    previewTitle: 'Preview',
    previewBody: 'Help & Support and FAQs will use this language immediately.',
  },
  support: {
    screenTitle: 'Help & Support',
    heroEyebrow: 'Partner Help Desk',
    heroTitle: 'Partner support',
    heroBody: 'Duty, delivery, COD and account help for your MayapurBazaar shift.',
    deskHours: 'Desk hours',
    response: 'Response',
    callSupport: 'Call Support',
    numberUnavailable: 'Number unavailable',
    faqs: 'FAQs',
    callUnavailableHint:
      'Support phone number is unavailable. Raise a request below or visit your store desk.',
    dialerFailed: 'Could not open the phone dialer.',
    quickHelp: 'Quick help',
    raiseTitle: 'Raise a request',
    raiseBody: 'Choose a topic. Your store desk can follow up during the shift.',
    requestTopics: ['Delivery stuck', 'COD dispute', 'Missing offers', 'Account access'],
    ticketNoted: (topic) =>
      `Request noted: ${topic}. Share details with your store desk at the next check-in if needed.`,
    commonQuestions: 'Common questions',
    showAll: 'Show all',
    topicsCount: (count) => `${count} topics`,
    appSettings: 'App settings',
    recentRequests: 'Your recent requests',
    noRequests: 'No requests raised yet this session.',
  },
  faq: {
    screenTitle: 'FAQs & Guidelines',
    introTitle: 'Partner guidelines',
    introBody: 'Clear answers for check-in, deliveries, COD completion and payouts.',
    guidelinesTitle: 'Shift guidelines',
    questionsTitle: 'Frequently asked',
  },
  categories: [
    {
      id: 'delivery',
      label: 'Active delivery',
      description: 'Pickup delays, wrong address, customer unreachable',
    },
    {
      id: 'payments',
      label: 'Payments',
      description: 'COD, payouts, invoice and settlement questions',
    },
    {
      id: 'account',
      label: 'Account',
      description: 'Profile, documents, login and approval status',
    },
    {
      id: 'duty',
      label: 'Store duty',
      description: 'Check-in, checkout, shifts and attendance',
    },
    {
      id: 'app',
      label: 'App',
      description: 'Missing offers, navigation help',
    },
  ],
  faqs: [
    {
      id: 'faq-check-in',
      category: 'duty',
      question: 'Why can’t I open New Orders?',
      answer:
        'New Orders and the Dashboard unlock only after you are approved and checked in at your assigned store. Use Check In from the sidebar, then slide to start your shift.',
    },
    {
      id: 'faq-active',
      category: 'delivery',
      question: 'Can I accept another order while one is active?',
      answer:
        'You can hold multiple running orders. New assignments open the New Order Request screen — swipe to accept or reject. Customer address and phone stay hidden until you accept.',
    },
    {
      id: 'faq-cod',
      category: 'payments',
      question: 'How do I complete a COD delivery?',
      answer:
        'On Active Delivery, open Slide to Delivered and confirm Cash Collected when a collect amount is shown. Driver earnings are separate from the COD amount.',
    },
    {
      id: 'faq-checkout',
      category: 'duty',
      question: 'Why is Check Out blocked?',
      answer:
        'Check Out is blocked while an active delivery is unfinished. Complete the trip first, then end your shift from the sidebar.',
    },
    {
      id: 'faq-call',
      category: 'delivery',
      question: 'Call Customer is unavailable. What should I do?',
      answer:
        'The dialer only opens when the accepted order includes a valid customer number. If it is missing, use Directions, contact the store desk, or raise a support request.',
    },
    {
      id: 'faq-payout',
      category: 'payments',
      question: 'When do invoices and payouts update?',
      answer:
        'Invoice and Transaction History show partner review figures on this device. Final settlement is confirmed by your assigned store after the shift period closes.',
    },
    {
      id: 'faq-approval',
      category: 'account',
      question: 'My account is pending approval. What next?',
      answer:
        'Stay on the approval status screen until an admin reviews your registration. Help & Support remains available if you need guidance while waiting.',
    },
    {
      id: 'faq-alerts',
      category: 'app',
      question: 'How do I control order alerts?',
      answer:
        'Open Settings → Notifications. You can turn new-order alerts, sound and vibration on or off for this device.',
    },
  ],
  guidelines: [
    {
      id: 'g-checkin',
      title: 'Check in before taking offers',
      body: 'Start your shift at the assigned store. New Orders stay locked until check-in succeeds.',
    },
    {
      id: 'g-accept',
      title: 'Accept only what you can deliver',
      body: 'Review distance and piece count on the request screen. Reject promptly if you cannot complete the trip.',
    },
    {
      id: 'g-cod',
      title: 'Handle COD carefully',
      body: 'Collect the exact amount shown, confirm Cash Collected, and settle with the store before checkout when required.',
    },
    {
      id: 'g-support',
      title: 'Use Help & Support for blockers',
      body: 'Raise a request for stuck deliveries, missing offers or account access. Visit the store desk for urgent issues.',
    },
  ],
  sampleAlerts: [
    {
      id: 'a1',
      kind: 'new_order',
      title: 'New order offer',
      body: 'A nearby delivery request is waiting for your response.',
      timeLabel: '2 min ago',
    },
    {
      id: 'a2',
      kind: 'duty',
      title: 'Duty reminder',
      body: 'Check in at your assigned store to unlock New Orders.',
      timeLabel: '25 min ago',
    },
    {
      id: 'a3',
      kind: 'earnings',
      title: 'Earnings tip',
      body: 'Today’s completed trips are ready to review in Finance.',
      timeLabel: '1 hr ago',
    },
  ],
};

const HI: SettingsBundle = {
  hub: {
    title: 'सेटिंग्स',
    intro: 'अलर्ट, भाषा, प्रोफ़ाइल और सहायता यहाँ से प्रबंधित करें।',
    profileLabel: 'प्रोफ़ाइल',
    profileHint: 'पार्टनर पहचान और लॉगआउट',
    notificationsLabel: 'सूचनाएँ',
    notificationsHint: 'ऑर्डर, ड्यूटी और कमाई अलर्ट',
    languageLabel: 'भाषा',
    languageHint: 'ऐप की भाषा',
    supportLabel: 'सहायता',
    supportHint: 'डेस्क समय और अनुरोध',
    faqLabel: 'FAQ और दिशानिर्देश',
    faqHint: 'ड्यूटी और डिलीवरी मार्गदर्शन',
  },
  notifications: {
    title: 'सूचनाएँ',
    intro: 'इस डिवाइस पर कौन-से पार्टनर अलर्ट मिलें, चुनें।',
    prefsTitle: 'अलर्ट प्राथमिकताएँ',
    newOrdersLabel: 'नए ऑर्डर अलर्ट',
    newOrdersHint: 'चेक-इन के दौरान आने वाले ऑफ़र',
    dutyLabel: 'ड्यूटी रिमाइंडर',
    dutyHint: 'चेक-इन और शिफ्ट सुझाव',
    earningsLabel: 'कमाई अपडेट',
    earningsHint: 'पेआउट और इनवॉइस सुझाव',
    soundLabel: 'अलर्ट ध्वनि',
    soundHint: 'नए ऑर्डर पर ध्वनि चलाएँ',
    vibrationLabel: 'वाइब्रेशन',
    vibrationHint: 'नए ऑर्डर पर वाइब्रेट करें',
    systemTitle: 'डिवाइस अनुमति',
    systemBody: 'सिस्टम नोटिफिकेशन अनुमति फ़ोन सेटिंग्स में नियंत्रित होती है।',
    openSystem: 'सिस्टम सेटिंग्स खोलें',
    systemOpened: 'डिवाइस सेटिंग्स खोली गईं।',
    systemFailed: 'इस डिवाइस पर सिस्टम सेटिंग्स नहीं खुल सकीं।',
    recentTitle: 'हाल की सूचनाएँ',
    recentEmpty: 'आपकी वर्तमान प्राथमिकताओं से मेल खाने वाली कोई सूचना नहीं है।',
    saved: 'प्राथमिकता इस डिवाइस पर सेव हो गई।',
  },
  language: {
    title: 'भाषा',
    intro: 'सेटिंग्स, सहायता और FAQ के लिए भाषा चुनें।',
    applied: 'भाषा अपडेट हो गई।',
    previewTitle: 'पूर्वावलोकन',
    previewBody: 'सहायता और FAQ तुरंत इसी भाषा में दिखेंगे।',
  },
  support: {
    screenTitle: 'सहायता',
    heroEyebrow: 'पार्टनर हेल्प डेस्क',
    heroTitle: 'पार्टनर सहायता',
    heroBody: 'ड्यूटी, डिलीवरी, COD और अकाउंट सहायता।',
    deskHours: 'डेस्क समय',
    response: 'प्रतिक्रिया',
    callSupport: 'सपोर्ट कॉल करें',
    numberUnavailable: 'नंबर उपलब्ध नहीं',
    faqs: 'FAQ',
    callUnavailableHint:
      'सपोर्ट नंबर उपलब्ध नहीं है। नीचे अनुरोध दर्ज करें या स्टोर डेस्क पर जाएँ।',
    dialerFailed: 'फ़ोन डायलर नहीं खुल सका।',
    quickHelp: 'त्वरित सहायता',
    raiseTitle: 'अनुरोध दर्ज करें',
    raiseBody: 'विषय चुनें। स्टोर डेस्क शिफ्ट के दौरान फॉलो-अप कर सकता है।',
    requestTopics: ['डिलीवरी अटकी', 'COD विवाद', 'ऑफ़र नहीं दिख रहे', 'अकाउंट एक्सेस'],
    ticketNoted: (topic) =>
      `अनुरोध दर्ज: ${topic}. ज़रूरत हो तो अगले चेक-इन पर स्टोर डेस्क से विवरण साझा करें।`,
    commonQuestions: 'सामान्य प्रश्न',
    showAll: 'सभी दिखाएँ',
    topicsCount: (count) => `${count} विषय`,
    appSettings: 'ऐप सेटिंग्स',
    recentRequests: 'आपके हाल के अनुरोध',
    noRequests: 'इस सत्र में अभी कोई अनुरोध नहीं।',
  },
  faq: {
    screenTitle: 'FAQ और दिशानिर्देश',
    introTitle: 'पार्टनर दिशानिर्देश',
    introBody: 'चेक-इन, डिलीवरी, COD और पेआउट के स्पष्ट उत्तर।',
    guidelinesTitle: 'शिफ्ट दिशानिर्देश',
    questionsTitle: 'अक्सर पूछे जाने वाले प्रश्न',
  },
  categories: [
    {
      id: 'delivery',
      label: 'सक्रिय डिलीवरी',
      description: 'पिकअप देरी, गलत पता, ग्राहक उपलब्ध नहीं',
    },
    {
      id: 'payments',
      label: 'भुगतान',
      description: 'COD, पेआउट, इनवॉइस और सेटलमेंट',
    },
    {
      id: 'account',
      label: 'अकाउंट',
      description: 'प्रोफ़ाइल, दस्तावेज़, लॉगिन और अप्रूवल',
    },
    {
      id: 'duty',
      label: 'स्टोर ड्यूटी',
      description: 'चेक-इन, चेकआउट, शिफ्ट और उपस्थिति',
    },
    {
      id: 'app',
      label: 'ऐप',
      description: 'गायब ऑफ़र, नेविगेशन सहायता',
    },
  ],
  faqs: [
    {
      id: 'faq-check-in',
      category: 'duty',
      question: 'New Orders क्यों नहीं खुल रहे?',
      answer:
        'New Orders और डैशबोर्ड तभी खुलते हैं जब आप अप्रूव्ड हों और असाइन स्टोर पर चेक-इन करें। साइडबार से Check In चुनें।',
    },
    {
      id: 'faq-active',
      category: 'delivery',
      question: 'एक सक्रिय ऑर्डर के दौरान दूसरा स्वीकार कर सकता हूँ?',
      answer:
        'आप कई रनिंग ऑर्डर रख सकते हैं। नया असाइनमेंट New Order Request स्क्रीन खोलता है — स्वीकार या अस्वीकार करें।',
    },
    {
      id: 'faq-cod',
      category: 'payments',
      question: 'COD डिलीवरी कैसे पूरी करें?',
      answer:
        'Active Delivery पर Slide to Delivered खोलें और दिखाए गए संग्रह राशि पर Cash Collected कन्फर्म करें।',
    },
    {
      id: 'faq-checkout',
      category: 'duty',
      question: 'Check Out क्यों ब्लॉक है?',
      answer:
        'सक्रिय डिलीवरी अधूरी होने पर Check Out ब्लॉक रहता है। पहले ट्रिप पूरी करें, फिर शिफ्ट समाप्त करें।',
    },
    {
      id: 'faq-call',
      category: 'delivery',
      question: 'Call Customer उपलब्ध नहीं है। क्या करें?',
      answer:
        'डायलर तभी खुलता है जब स्वीकार किए ऑर्डर में वैध नंबर हो। नंबर न हो तो Directions या स्टोर डेस्क उपयोग करें।',
    },
    {
      id: 'faq-payout',
      category: 'payments',
      question: 'इनवॉइस और पेआउट कब अपडेट होते हैं?',
      answer:
        'Invoice और Transaction History इस डिवाइस पर पार्टनर रिव्यू दिखाते हैं। अंतिम सेटलमेंट स्टोर कन्फर्म करता है।',
    },
    {
      id: 'faq-approval',
      category: 'account',
      question: 'अकाउंट अप्रूवल पेंडिंग है। आगे क्या?',
      answer:
        'अप्रूवल स्टेटस स्क्रीन पर रहें जब तक एडमिन रजिस्ट्रेशन रिव्यू न करे। प्रतीक्षा में Help & Support उपलब्ध है।',
    },
    {
      id: 'faq-alerts',
      category: 'app',
      question: 'ऑर्डर अलर्ट कैसे नियंत्रित करें?',
      answer:
        'Settings → Notifications खोलें। नए ऑर्डर अलर्ट, ध्वनि और वाइब्रेशन को इस डिवाइस पर चालू/बंद करें।',
    },
  ],
  guidelines: [
    {
      id: 'g-checkin',
      title: 'ऑफ़र लेने से पहले चेक-इन करें',
      body: 'असाइन स्टोर पर शिफ्ट शुरू करें। चेक-इन सफल होने तक New Orders लॉक रहते हैं।',
    },
    {
      id: 'g-accept',
      title: 'केवल वही स्वीकार करें जो डिलीवर कर सकें',
      body: 'रिक्वेस्ट स्क्रीन पर दूरी और पीस काउंट देखें। न कर सकें तो तुरंत अस्वीकार करें।',
    },
    {
      id: 'g-cod',
      title: 'COD सावधानी से संभालें',
      body: 'दिखाई गई सही राशि लें, Cash Collected कन्फर्म करें, और ज़रूरत हो तो चेकआउट से पहले स्टोर से सेटल करें।',
    },
    {
      id: 'g-support',
      title: 'रुकावटों के लिए Help & Support उपयोग करें',
      body: 'अटकी डिलीवरी, गायब ऑफ़र या अकाउंट एक्सेस के लिए अनुरोध दर्ज करें।',
    },
  ],
  sampleAlerts: [
    {
      id: 'a1',
      kind: 'new_order',
      title: 'नया ऑर्डर ऑफ़र',
      body: 'एक पास का डिलीवरी अनुरोध आपके जवाब की प्रतीक्षा में है।',
      timeLabel: '2 मि पहले',
    },
    {
      id: 'a2',
      kind: 'duty',
      title: 'ड्यूटी रिमाइंडर',
      body: 'New Orders अनलॉक करने के लिए असाइन स्टोर पर चेक-इन करें।',
      timeLabel: '25 मि पहले',
    },
    {
      id: 'a3',
      kind: 'earnings',
      title: 'कमाई सुझाव',
      body: 'आज की पूर्ण ट्रिप Finance में देखने के लिए तैयार हैं।',
      timeLabel: '1 घं पहले',
    },
  ],
};

const BN: SettingsBundle = {
  hub: {
    title: 'সেটিংস',
    intro: 'অ্যালার্ট, ভাষা, প্রোফাইল ও সহায়তা এখান থেকে পরিচালনা করুন।',
    profileLabel: 'প্রোফাইল',
    profileHint: 'পার্টনার পরিচয় ও লগআউট',
    notificationsLabel: 'নোটিফিকেশন',
    notificationsHint: 'অর্ডার, ডিউটি ও আয়ের অ্যালার্ট',
    languageLabel: 'ভাষা',
    languageHint: 'অ্যাপের ভাষা',
    supportLabel: 'সহায়তা',
    supportHint: 'ডেস্ক সময় ও অনুরোধ',
    faqLabel: 'FAQ ও নির্দেশিকা',
    faqHint: 'ডিউটি ও ডেলিভারি নির্দেশনা',
  },
  notifications: {
    title: 'নোটিফিকেশন',
    intro: 'এই ডিভাইসে কোন পার্টনার অ্যালার্ট পাবেন তা বেছে নিন।',
    prefsTitle: 'অ্যালার্ট পছন্দ',
    newOrdersLabel: 'নতুন অর্ডার অ্যালার্ট',
    newOrdersHint: 'চেক-ইন থাকা অবস্থায় ইনকামিং অফার',
    dutyLabel: 'ডিউটি রিমাইন্ডার',
    dutyHint: 'চেক-ইন ও শিফট টিপস',
    earningsLabel: 'আয় আপডেট',
    earningsHint: 'পেআউট ও ইনভয়েস টিপস',
    soundLabel: 'অ্যালার্ট সাউন্ড',
    soundHint: 'নতুন অর্ডারে সাউন্ড চালান',
    vibrationLabel: 'ভাইব্রেশন',
    vibrationHint: 'নতুন অর্ডারে ভাইব্রেট করুন',
    systemTitle: 'ডিভাইস অনুমতি',
    systemBody: 'সিস্টেম নোটিফিকেশন অনুমতি ফোন সেটিংসে নিয়ন্ত্রিত হয়।',
    openSystem: 'সিস্টেম সেটিংস খুলুন',
    systemOpened: 'ডিভাইস সেটিংস খোলা হয়েছে।',
    systemFailed: 'এই ডিভাইসে সিস্টেম সেটিংস খোলা যায়নি।',
    recentTitle: 'সাম্প্রতিক অ্যালার্ট',
    recentEmpty: 'আপনার বর্তমান পছন্দের সাথে মিলে এমন কোনো অ্যালার্ট নেই।',
    saved: 'পছন্দ এই ডিভাইসে সেভ হয়েছে।',
  },
  language: {
    title: 'ভাষা',
    intro: 'সেটিংস, সহায়তা ও FAQ-এর জন্য ভাষা বেছে নিন।',
    applied: 'ভাষা আপডেট হয়েছে।',
    previewTitle: 'প্রিভিউ',
    previewBody: 'সহায়তা ও FAQ অবিলম্বে এই ভাষায় দেখাবে।',
  },
  support: {
    screenTitle: 'সহায়তা',
    heroEyebrow: 'পার্টনার হেল্প ডেস্ক',
    heroTitle: 'পার্টনার সাপোর্ট',
    heroBody: 'ডিউটি, ডেলিভারি, COD ও অ্যাকাউন্ট সহায়তা।',
    deskHours: 'ডেস্ক সময়',
    response: 'প্রতিক্রিয়া',
    callSupport: 'সাপোর্ট কল করুন',
    numberUnavailable: 'নম্বর নেই',
    faqs: 'FAQ',
    callUnavailableHint:
      'সাপোর্ট নম্বর নেই। নিচে অনুরোধ দিন বা স্টোর ডেস্কে যান।',
    dialerFailed: 'ফোন ডায়ালার খোলা যায়নি।',
    quickHelp: 'দ্রুত সহায়তা',
    raiseTitle: 'অনুরোধ জানান',
    raiseBody: 'একটি বিষয় বেছে নিন। স্টোর ডেস্ক শিফটে ফলোআপ করতে পারে।',
    requestTopics: ['ডেলিভারি আটকে', 'COD বিবাদ', 'অফার নেই', 'অ্যাকাউন্ট অ্যাক্সেস'],
    ticketNoted: (topic) =>
      `অনুরোধ নোট করা হয়েছে: ${topic}. প্রয়োজনে পরের চেক-ইনে স্টোর ডেস্কে বিস্তারিত জানান।`,
    commonQuestions: 'সাধারণ প্রশ্ন',
    showAll: 'সব দেখান',
    topicsCount: (count) => `${count} বিষয়`,
    appSettings: 'অ্যাপ সেটিংস',
    recentRequests: 'আপনার সাম্প্রতিক অনুরোধ',
    noRequests: 'এই সেশনে এখনও কোনো অনুরোধ নেই।',
  },
  faq: {
    screenTitle: 'FAQ ও নির্দেশিকা',
    introTitle: 'পার্টনার নির্দেশিকা',
    introBody: 'চেক-ইন, ডেলিভারি, COD ও পেআউটের স্পষ্ট উত্তর।',
    guidelinesTitle: 'শিফট নির্দেশিকা',
    questionsTitle: 'প্রায়শই জিজ্ঞাসিত',
  },
  categories: [
    {
      id: 'delivery',
      label: 'সক্রিয় ডেলিভারি',
      description: 'পিকআপ দেরি, ভুল ঠিকানা, গ্রাহক পাওয়া যাচ্ছে না',
    },
    {
      id: 'payments',
      label: 'পেমেন্ট',
      description: 'COD, পেআউট, ইনভয়েস ও সেটেলমেন্ট',
    },
    {
      id: 'account',
      label: 'অ্যাকাউন্ট',
      description: 'প্রোফাইল, ডকুমেন্ট, লগইন ও অ্যাপ্রুভাল',
    },
    {
      id: 'duty',
      label: 'স্টোর ডিউটি',
      description: 'চেক-ইন, চেকআউট, শিফট ও উপস্থিতি',
    },
    {
      id: 'app',
      label: 'অ্যাপ',
      description: 'অফার নেই, নেভিগেশন সহায়তা',
    },
  ],
  faqs: [
    {
      id: 'faq-check-in',
      category: 'duty',
      question: 'New Orders কেন খুলছে না?',
      answer:
        'আপনি অ্যাপ্রুভড এবং অ্যাসাইন স্টোরে চেক-ইন করলেই New Orders ও ড্যাশবোর্ড আনলক হয়। সাইডবার থেকে Check In ব্যবহার করুন।',
    },
    {
      id: 'faq-active',
      category: 'delivery',
      question: 'একটি অর্ডার চলাকালীন আরেকটি নিতে পারি?',
      answer:
        'একাধিক রানিং অর্ডার রাখা যায়। নতুন অ্যাসাইনমেন্ট New Order Request স্ক্রিন খোলে — অ্যাকসেপ্ট বা রিজেক্ট করুন।',
    },
    {
      id: 'faq-cod',
      category: 'payments',
      question: 'COD ডেলিভারি কীভাবে শেষ করব?',
      answer:
        'Active Delivery-তে Slide to Delivered খুলে দেখানো কালেক্ট অ্যামাউন্টে Cash Collected কনফার্ম করুন।',
    },
    {
      id: 'faq-checkout',
      category: 'duty',
      question: 'Check Out কেন ব্লক?',
      answer:
        'সক্রিয় ডেলিভারি অসম্পূর্ণ থাকলে Check Out ব্লক থাকে। আগে ট্রিপ শেষ করুন, তারপর শিফট শেষ করুন।',
    },
    {
      id: 'faq-call',
      category: 'delivery',
      question: 'Call Customer পাওয়া যাচ্ছে না। কী করব?',
      answer:
        'অ্যাকসেপ্ট করা অর্ডারে বৈধ নম্বর থাকলেই ডায়ালার খোলে। নম্বর না থাকলে Directions বা স্টোর ডেস্ক ব্যবহার করুন।',
    },
    {
      id: 'faq-payout',
      category: 'payments',
      question: 'ইনভয়েস ও পেআউট কখন আপডেট হয়?',
      answer:
        'Invoice ও Transaction History এই ডিভাইসে পার্টনার রিভিউ দেখায়। চূড়ান্ত সেটেলমেন্ট স্টোর নিশ্চিত করে।',
    },
    {
      id: 'faq-approval',
      category: 'account',
      question: 'অ্যাকাউন্ট অ্যাপ্রুভাল পেন্ডিং। এরপর কী?',
      answer:
        'অ্যাডমিন রেজিস্ট্রেশন রিভিউ না করা পর্যন্ত অ্যাপ্রুভাল স্ট্যাটাস স্ক্রিনে থাকুন। অপেক্ষায় Help & Support পাওয়া যায়।',
    },
    {
      id: 'faq-alerts',
      category: 'app',
      question: 'অর্ডার অ্যালার্ট কীভাবে নিয়ন্ত্রণ করব?',
      answer:
        'Settings → Notifications খুলুন। নতুন অর্ডার অ্যালার্ট, সাউন্ড ও ভাইব্রেশন এই ডিভাইসে চালু/বন্ধ করুন।',
    },
  ],
  guidelines: [
    {
      id: 'g-checkin',
      title: 'অফার নেওয়ার আগে চেক-ইন করুন',
      body: 'অ্যাসাইন স্টোরে শিফট শুরু করুন। সফল চেক-ইন পর্যন্ত New Orders লক থাকে।',
    },
    {
      id: 'g-accept',
      title: 'যেটা ডেলিভার করতে পারবেন শুধু সেটাই নিন',
      body: 'রিকোয়েস্ট স্ক্রিনে দূরত্ব ও পিস কাউন্ট দেখুন। না পারলে দ্রুত রিজেক্ট করুন।',
    },
    {
      id: 'g-cod',
      title: 'COD সতর্কভাবে হ্যান্ডল করুন',
      body: 'দেখানো সঠিক অ্যামাউন্ট নিন, Cash Collected কনফার্ম করুন, প্রয়োজনে চেকআউটের আগে স্টোরে সেটেল করুন।',
    },
    {
      id: 'g-support',
      title: 'বাধার জন্য Help & Support ব্যবহার করুন',
      body: 'আটকে যাওয়া ডেলিভারি, অফার না থাকা বা অ্যাকাউন্ট অ্যাক্সেসের জন্য অনুরোধ জানান।',
    },
  ],
  sampleAlerts: [
    {
      id: 'a1',
      kind: 'new_order',
      title: 'নতুন অর্ডার অফার',
      body: 'কাছের একটি ডেলিভারি অনুরোধ আপনার জবাবের অপেক্ষায়।',
      timeLabel: '২ মি আগে',
    },
    {
      id: 'a2',
      kind: 'duty',
      title: 'ডিউটি রিমাইন্ডার',
      body: 'New Orders আনলক করতে অ্যাসাইন স্টোরে চেক-ইন করুন।',
      timeLabel: '২৫ মি আগে',
    },
    {
      id: 'a3',
      kind: 'earnings',
      title: 'আয় টিপ',
      body: 'আজকের সম্পন্ন ট্রিপ Finance-এ দেখার জন্য প্রস্তুত।',
      timeLabel: '১ ঘণ্টা আগে',
    },
  ],
};

const BUNDLES: Record<AppLanguageId, SettingsBundle> = {
  en: EN,
  hi: HI,
  bn: BN,
};

export function getSettingsCopy(language: AppLanguageId): SettingsBundle {
  return BUNDLES[language] ?? EN;
}
