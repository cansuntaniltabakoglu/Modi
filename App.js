// --- FIREBASE IMPORTLARI ---
// --- FIREBASE IMPORTLARI (EN TEPEYE YAPIŞTIR) ---
// --- FIREBASE IMPORTLARI ---
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { addDoc, collection, doc, getDoc, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { auth, db } from './firebaseConfig';
// 👇 İŞTE BURAYA EKLİYORSUN 👇
// --- SES VE SLIDER İÇİN GEREKLİLER ---
import Slider from '@react-native-community/slider';
import { Audio, ResizeMode, Video } from 'expo-av';
import LottieView from 'lottie-react-native';

import {
    Activity,
    ArrowLeft,
    BatteryLow,
    Bell,
    Bird,
    BookOpen,
    Brain,
    Briefcase,
    Calendar,
    Cat,
    CheckCircle2,
    ChevronRight, // <--- İşte eksik olan parça buydu!
    ClipboardList,
    Cloud,
    CloudRain,
    Coffee,
    Eye,
    EyeOff,
    Fish,
    Flame,
    Frown,
    Heart,
    Lock,
    LogOut,
    MessageCircle,
    Moon,
    Music,
    Music2,
    Palette,
    Pause,
    PawPrint,
    Play,
    Rabbit,
    Send,
    ShieldCheck,
    ShoppingBag,
    Smile,
    Sparkles,
    Star,
    Stethoscope,
    Sun,
    User,
    Users,
    Waves,
    Wind,
    X,
    Zap
} from 'lucide-react-native';
import { createContext, useEffect, useRef, useState } from 'react';
import {
    Alert,
    Animated,
    BackHandler,
    Dimensions,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

// --- EXPO NOTIFICATIONS IMPORTS ---
import * as Notifications from 'expo-notifications';

const { width, height } = Dimensions.get('window');

// --- BİLDİRİM AYARLARI ---
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
    }),
});

// --- GEMINI API ENTEGRASYONU ---
const apiKey = "AIzaSyD3SfSuQIBzaWzIuauEbadKdmlVRch7rNo"; // Runtime environment provides this

const callGemini = async (prompt, systemPrompt = "") => {
    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
                }),
            }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "API Hatası");
        return data.candidates?.[0]?.content?.parts?.[0]?.text || "Mırrr... Anlayamadım 🐾";
    } catch (error) {
        console.error("Gemini Error:", error);
        const fallbacks = [
            "Şu an zihnim biraz karışık mırr... 🐾",
            "Bağlantımız koptu ama ben buradayım ❤️",
            "Biraz bekleyip tekrar dener misin? 🐱"
        ];
        return fallbacks[Math.floor(Math.random() * fallbacks.length)];
    }
};

// --- YARDIMCI FONKSİYONLAR ---

const getLocalISODate = () => {
    const d = new Date();
    const z = d.getTimezoneOffset() * 60 * 1000;
    const local = new Date(d - z);
    return local.toISOString().split('T')[0];
};

const calculateLevel = (xp) => {
    return Math.floor(xp / 100) + 1;
};
// --- ZAMAN HESAPLAYICI (FIREBASE İÇİN) ---
const formatTimeAgo = (timestamp) => {
    if (!timestamp) return 'Az önce';
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'Az önce';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} dk önce`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} sa önce`;
    return `${Math.floor(hours / 24)} gün önce`;
};

const getMoodColorForCalendar = (moodId) => {
    switch (moodId) {
        case 'mutlu': return '#4ade80'; // green-400
        case 'sakin': return '#60a5fa'; // blue-400
        case 'uzgun':
        case 'yalniz':
        case 'yorgun': return '#facc15'; // yellow-400
        case 'kaygili':
        case 'ofkeli':
        case 'bunalmis': return '#f87171'; // red-400
        default: return '#d1d5db'; // gray-300
    }
};

// --- GLOBAL EVENT CONTEXT (NEGATIVE MOOD) ---
const NegativeMoodContext = createContext({
    show: false,
    mood: null,
    trigger: (mood) => { },
    dismiss: () => { }
});

const NegativeMoodProvider = ({ children }) => {
    const [state, setState] = useState({ show: false, mood: null });
    const trigger = (mood) => setState({ show: true, mood });
    const dismiss = () => setState({ show: false, mood: null });
    return (
        <NegativeMoodContext.Provider value={{ ...state, trigger, dismiss }}>
            {children}
        </NegativeMoodContext.Provider>
    );
};

// --- 1. YAPILANDIRMA VE VERİ SETLERİ ---

const DUYGULAR = {
    MUTLU: { id: 'mutlu', etiket: 'Mutlu', bg: '#fff7ed', accent: '#d97706', blob: '#fdba74', Icon: Sparkles, mesaj: "Seninle parlıyorum." },
    SAKIN: { id: 'sakin', etiket: 'Sakin', bg: '#f0fdfa', accent: '#0d9488', blob: '#5eead4', Icon: Wind, mesaj: "Şu an her şey yolunda." },
    UZGUN: { id: 'uzgun', etiket: 'Üzgün', bg: '#eff6ff', accent: '#475569', blob: '#93c5fd', Icon: Cloud, mesaj: "Yanındayım, sessizce." },
    OFKELI: { id: 'ofkeli', etiket: 'Öfkeli', bg: '#fff1f2', accent: '#e11d48', blob: '#fda4af', Icon: Frown, mesaj: "Ateşin sönmesini bekleyelim." },
    KAYGILI: { id: 'kaygili', etiket: 'Kaygılı', bg: '#f5f3ff', accent: '#7c3aed', blob: '#c4b5fd', Icon: Zap, mesaj: "Güvendeyiz, geçecek." },
    YORGUN: { id: 'yorgun', etiket: 'Yorgun', bg: '#fafaf9', accent: '#78716c', blob: '#d6d3d1', Icon: Moon, mesaj: "Sadece dinlenelim." },
    YALNIZ: { id: 'yalniz', etiket: 'Yalnız', bg: '#eef2ff', accent: '#4f46e5', blob: '#a5b4fc', Icon: Coffee, mesaj: "Buradayım, gitmedim." },
    BUNALMIS: { id: 'bunalmis', etiket: 'Bunalmış', bg: '#f4f4f5', accent: '#52525b', blob: '#a1a1aa', Icon: X, mesaj: "Çok fazla ses var..." },
};

const ODA_ESYALARI = [
    { id: 'yastik', ikon: '🛏️', x: '20%', y: '80%', scale: 1.2 },
    { id: 'bitki', ikon: '🌿', x: '80%', y: '75%', scale: 1.5 },
    { id: 'isik', ikon: '✨', x: '85%', y: '20%', scale: 1 },
    { id: 'kitap', ikon: '📚', x: '15%', y: '85%', scale: 0.8 },
    { id: 'oyuncak', ikon: '🧶', x: '30%', y: '90%', scale: 0.8 }
];

const AVATARLAR = {
    soft_neutral: [
        { id: 'soft_01', icon: User, color: '#f1f5f9', iconColor: '#475569', label: 'Sakin' },
        { id: 'soft_02', icon: Smile, color: '#ccfbf1', iconColor: '#0d9488', label: 'Gülümseyen' },
        { id: 'soft_03', icon: Wind, color: '#f5f5f4', iconColor: '#57534e', label: 'Nötr' }
    ],
    warm_positive: [
        { id: 'warm_01', icon: Sun, color: '#fef3c7', iconColor: '#d97706', label: 'Güneşli' },
        { id: 'warm_02', icon: Heart, color: '#ffe4e6', iconColor: '#e11d48', label: 'Sevgi' },
        { id: 'warm_03', icon: Sparkles, color: '#ffedd5', iconColor: '#ea580c', label: 'Umut' }
    ],
    cute_animal: [
        { id: 'animal_cat', icon: Cat, color: '#dbeafe', iconColor: '#2563eb', label: 'Kedi' },
        { id: 'animal_rabbit', icon: Rabbit, color: '#fce7f3', iconColor: '#db2777', label: 'Tavşan' },
        { id: 'animal_bird', icon: Bird, color: '#e0f2fe', iconColor: '#0284c7', label: 'Kuş' }
    ]
};
const flattenAvatars = Object.values(AVATARLAR).flat();

const IRKLAR = {
    // --- SOKAK KEDİLERİ (BALIK İLE ALINIR) ---
    SARMAN: { id: 'sarman', ad: 'Bizim Sarman', renk: '#ffcc80', desen: 'cizgili', premium: false, minLevel: 1, satinalmaTuru: 'balik', fiyat: 'Ücretsiz', fiyatDegeri: 0 },
    TUXEDO: { id: 'tuxedo', ad: 'Tuxedo', renk: '#333333', desen: 'yama', premium: false, minLevel: 2, satinalmaTuru: 'balik', fiyat: '50 🐟', fiyatDegeri: 50 },
    TEKIR: { id: 'tekir', ad: 'Sokak Tekiri', renk: '#bdbdbd', desen: 'cizgili', premium: false, minLevel: 3, satinalmaTuru: 'balik', fiyat: '100 🐟', fiyatDegeri: 100 },

    // --- CİNS KEDİLER (GERÇEK PARA/TL İLE ALINIR) ---
    VAN: { id: 'van_kedisi', ad: 'Van Kedisi', renk: '#ffffff', desen: 'tekgoz', premium: true, minLevel: 1, satinalmaTuru: 'tl', fiyat: '59.99 ₺', fiyatDegeri: 59.99 },
    NORVEC: { id: 'norvec_orman_kedisi', ad: 'Norveç Orman', renk: '#8d6e63', desen: 'tuylu', premium: true, minLevel: 1, satinalmaTuru: 'tl', fiyat: '89.99 ₺', fiyatDegeri: 89.99 },
    ANKARA: { id: 'ankara_kedisi', ad: 'Ankara Kedisi', renk: '#f5f5f5', desen: 'tuylu', premium: true, minLevel: 1, satinalmaTuru: 'tl', fiyat: '129.99 ₺', fiyatDegeri: 129.99 },
    SCOTTISH: { id: 'scottish_fold', ad: 'Scottish Fold', renk: '#9ca3af', desen: 'cizgili', premium: true, minLevel: 1, satinalmaTuru: 'tl', fiyat: '149.99 ₺', fiyatDegeri: 149.99 }
};

const TEMALAR = {
    STANDART: { id: 'standart', ad: 'Sakin Oda', stil: { backgroundColor: '#fff7ed' }, premium: false },
    UZAY: { id: 'uzay', ad: 'Uzay Teması', stil: { backgroundColor: '#0f172a' }, ozelEfekt: 'yildizlar', premium: true, fiyat: '39.99 TL' },
    OSMANLI: { id: 'osmanli_evi', ad: 'Osmanlı Evi', stil: { backgroundColor: '#fffbeb' }, ozelEfekt: 'motif', premium: true, fiyat: '39.99 TL' }
};

const ARACLAR = [
    { id: 'beck_anxiety', ad: 'Beck Anksiyete', desc: 'Kaygı düzeyini ölç.', ikon: Stethoscope, bg: '#ffe4e6', color: '#e11d48', odul: 60 },
    { id: 'beck_depression', ad: 'Beck Depresyon', desc: 'Ruh halini analiz et.', ikon: ClipboardList, bg: '#dbeafe', color: '#2563eb', odul: 60 },
    { id: 'mbti_test', ad: '16 Kişilik Testi', desc: 'Kendini keşfet.', ikon: Users, bg: '#ede9fe', color: '#7c3aed', odul: 50 },
    { id: 'mirmir_nefesi', ad: 'Mırmır Nefesi', desc: 'Sakinleştirici nefes.', ikon: Wind, bg: '#ccfbf1', color: '#0d9488', odul: 10 },
    { id: 'dusunce_yumagi', ad: 'Düşünce Yumağı', desc: 'Düşünceleri çöz.', ikon: Activity, bg: '#fce7f3', color: '#db2777', odul: 20 },
    { id: 'endise_kutusu', ad: 'Endişe Kutusu', desc: 'Endişeni kilitle.', ikon: Lock, bg: '#e0e7ff', color: '#4f46e5', odul: 15 },
];

const YOLCULUKLAR = [
    {
        id: 'kurumsal_performans',
        baslik: "Performans Baskısı",
        tamBaslik: "Kurumsal Hayatta Performans Baskısıyla Başa Çıkma",
        sure: "14 Gün",
        uzmanOnayi: "Uzm. Psk. Destekli",
        ikon: Briefcase,
        bg: "#dbeafe", color: "#2563eb",
        aciklama: "İş hayatındaki stresi yönetmek, sınırlarını korumak ve tükenmişliği önlemek için 2 haftalık yoğunlaştırılmış rehber.",
        haftalikSorular: ["Bu hafta iş hayatında seni en çok zorlayan an hangisiydi?", "Kendine karşı biraz daha anlayışlı davrandığın bir an oldu mu?"],
        gunler: [
            {
                gun: 1, tema: "Baskıyı Tanımak", aciklama: "Bedenindeki stres sinyallerini fark et.",
                gorevler: [{ id: 'kp_1', type: 'reading', baslik: "Stres Günlüğü", desc: "Bugün seni geren 3 anı not al.", sure: "5 dk", rehber: "Bugün iş yerinde omzunun kasıldığı, nefesinin hızlandığı veya midene kramp girdiği 3 anı yakala. Telefonuna kısa notlar al: 'Saat 14:00, toplantı sırasında yetersiz hissettim.' Sadece gözlemle, yargılama." }]
            },
            {
                gun: 2, tema: "Mükemmeliyetçilik", aciklama: "Hata yapma korkusuyla yüzleş.",
                gorevler: [{ id: 'kp_2', type: 'writing', baslik: "Yeterince İyi", desc: "'Mükemmel' yerine 'Bitti' de.", sure: "3 dk", rehber: "Bugün tamamladığın bir işe bak ve kendine şunu söyle: 'Bu iş şu an için yeterince iyi ve bitti.' Mükemmeli aramak yerine, tamamlamanın huzurunu hisset." }]
            },
            {
                gun: 3, tema: "Sınır Koymak", aciklama: "Hayır demenin gücünü keşfet.",
                gorevler: [{ id: 'kp_3', type: 'action', baslik: "Küçük Bir Hayır", desc: "Bugün ufak bir talebe hayır de.", sure: "Gün boyu", rehber: "Bugün iş arkadaşından gelen, senin önceliğin olmayan ufak bir ricayı nazikçe geri çevir. 'Şu an kendi işime odaklanmalıyım, maalesef bakamam' demeyi dene." }]
            },
            {
                gun: 4, tema: "Mola Vermek", aciklama: "Dinlenmek zaman kaybı değildir.",
                gorevler: [{ id: 'kp_4', type: 'breathing', baslik: "Kahve Molası Nefesi", desc: "Kahveni al, 2 dk kokusuna odaklan.", sure: "2 dk", rehber: "Kahveni veya çayını aldığında hemen masana dönme. 2 dakika boyunca sadece bardağın sıcaklığına ve kokusuna odaklan. İş düşüncelerini o 2 dakika için kapıda bırak." }]
            },
            {
                gun: 5, tema: "Kıyaslama Tuzağı", aciklama: "Kendi yoluna odaklan.",
                gorevler: [{ id: 'kp_5', type: 'writing', baslik: "Kendi Başarım", desc: "Geçen ayki kendinle yarış.", sure: "4 dk", rehber: "Başkalarının başarılarına bakıp kendini küçültme. Geçen ay yapamadığın ama bugün yapabildiğin bir şeyi bir kağıda yaz. Referans noktan sadece sensin." }]
            },
            {
                gun: 6, tema: "Geri Bildirim", aciklama: "Eleştirileri kişisel algılama.",
                gorevler: [{ id: 'kp_6', type: 'thinking', baslik: "Eleştiri Filtresi", desc: "Sadece işle ilgili kısmı al.", sure: "5 dk", rehber: "Eğer bugün bir eleştiri alırsan, bunu 'Ben yetersizim' olarak değil, 'Bu işin şu kısmı geliştirilmeli' olarak duy. Kişiliğini işinden ayır." }]
            },
            {
                gun: 7, tema: "Hafta Sonu", aciklama: "Zihnini iş modundan çıkar.",
                gorevler: [{ id: 'kp_7', type: 'action', baslik: "Bildirimleri Kapat", desc: "Pazar günü maillere bakma.", sure: "1 Gün", rehber: "Telefonundaki iş maili bildirimlerini veya iş gruplarını bugün sessize al. Beyninin 'Tehlike geçti, dinlenebilirsin' mesajını almasına izin ver." }]
            },
            {
                gun: 8, tema: "Öz Şefkat", aciklama: "Kendine arkadaşın gibi davran.",
                gorevler: [{ id: 'kp_8', type: 'writing', baslik: "Kendine Mektup", desc: "Zorlanan kendine destek notu yaz.", sure: "5 dk", rehber: "Çok sevdiğin bir arkadaşın senin durumunda olsaydı ona ne derdin? 'Çok yoruldun, elinden geleni yapıyorsun' derdin değil mi? Aynı cümleleri kendine yaz." }]
            },
            {
                gun: 9, tema: "Önceliklendirme", aciklama: "Her şey acil değildir.",
                gorevler: [{ id: 'kp_9', type: 'planning', baslik: "Eisenhower Matrisi", desc: "İşlerini Acil/Önemli diye ayır.", sure: "10 dk", rehber: "Yapılacaklar listeni önüne al. Hangileri gerçekten 'Acil ve Önemli'? Hangileri devredilebilir? Sadece en kritik 3 maddeyi seç ve gerisini ertele." }]
            },
            {
                gun: 10, tema: "İş Arkadaşları", aciklama: "Destek istemekten çekinme.",
                gorevler: [{ id: 'kp_10', type: 'social', baslik: "Bir Kahve Ismarla", desc: "İş arkadaşınla iş dışı sohbet et.", sure: "5 dk", rehber: "Sevdiğin bir iş arkadaşını kahveye çağır ama kural şu: 5 dakika boyunca iş konuşmak yasak. Sadece havadan sudan, hobilerden konuşun." }]
            },
            {
                gun: 11, tema: "Belirsizlik", aciklama: "Kontrol edemediklerini bırak.",
                gorevler: [{ id: 'kp_11', type: 'meditation', baslik: "Akışına Bırak", desc: "Kısa farkındalık meditasyonu.", sure: "5 dk", rehber: "Gözlerini kapat. Kontrol edemediğin her şeyi (piyasa, yöneticinin ruh hali vb.) bir yaprağın üzerine koyup nehirde akıp gitmesini izle." }]
            },
            {
                gun: 12, tema: "Başarıyı Kutla", aciklama: "Küçük zaferleri gör.",
                gorevler: [{ id: 'kp_12', type: 'writing', baslik: "Zafer Listesi", desc: "İyi yaptığın 3 şeyi yaz.", sure: "3 dk", rehber: "Bugün veya bu hafta, ne kadar küçük olursa olsun, iyi hallettiğin 3 şeyi yaz. 'Maili zamanında attım' bile bir zaferdir." }]
            },
            {
                gun: 13, tema: "Gelecek Vizyonu", aciklama: "Kariyerin sadece bu iş değil.",
                gorevler: [{ id: 'kp_13', type: 'thinking', baslik: "Büyük Resim", desc: "5 yıl sonra bu stresi hatırlar mısın?", sure: "5 dk", rehber: "Şu an seni yiyip bitiren o sorunu düşün. 5 yıl sonra bu anı hatırlayacak mısın? Cevap hayırsa, şimdiki stres seviyeni ona göre düşür." }]
            },
            {
                gun: 14, tema: "Yeni Başlangıç", aciklama: "Daha güçlü bir sen.",
                gorevler: [{ id: 'kp_14', type: 'celebration', baslik: "Kendini Ödüllendir", desc: "Bu süreci tamamladın!", sure: "Süresiz", rehber: "14 günü tamamladın! Kendine maddi veya manevi güzel bir ödül ver. En sevdiğin tatlıyı ye veya uzun bir yürüyüşe çık. Bunu hak ettin." }]
            }
        ]
    },
    {
        id: 'anksiyete_yonetimi',
        baslik: "Kaygıyı Yönetmek",
        tamBaslik: "Anksiyete ile Başa Çıkma Programı",
        sure: "21 Gün",
        uzmanOnayi: "Klinik Psk. Onaylı",
        ikon: Zap,
        bg: "#ffe4e6", color: "#e11d48",
        aciklama: "Kaygı döngüsünü kırmak ve kontrolü geri kazanmak için 3 haftalık Bilişsel Davranışçı Terapi (BDT) temelli program.",
        gunler: [
            // 1. HAFTA: BEDEN FARKINDALIĞI
            { gun: 1, tema: "Nefes Farkındalığı", aciklama: "Bedeninle güvenli bağ kur.", gorevler: [{ id: 'ay_1', type: 'breathing', baslik: "4-7-8 Nefesi", desc: "Sinir sistemini yatıştır.", sure: "3 dk", rehber: "Burnundan 4 saniyede derin bir nefes al, nefesini 7 saniye içinde tut ve 8 saniyede ağzından 'huuu' sesiyle yavaşça ver. Bunu 4 set yap." }] },
            { gun: 2, tema: "Düşünce Bulutları", aciklama: "Düşünceler sadece misafirdir.", gorevler: [{ id: 'ay_2', type: 'meditation', baslik: "Gözlemci Ol", desc: "Düşünceleri yargılamadan izle.", sure: "5 dk", rehber: "Zihninden geçen kaygılı düşünceleri gökyüzündeki bulutlar gibi hayal et. Onlara tutunma, sadece geçip gitmelerini izle. Sen gökyüzüsün, düşünceler bulut." }] },
            { gun: 3, tema: "Beden Taraması", aciklama: "Gerginliği nerede tutuyorsun?", gorevler: [{ id: 'ay_3', type: 'body_scan', baslik: "Kas Gevşetme", desc: "Omuzları ve çeneni serbest bırak.", sure: "4 dk", rehber: "Sırayla ayak parmaklarından başlayıp başına kadar tüm kaslarını önce sık, sonra serbest bırak. Özellikle çeneni ve omuzlarını gevşetmeyi unutma." }] },
            { gun: 4, tema: "Endişe Saati", aciklama: "Kaygıyı ertelemeyi öğren.", gorevler: [{ id: 'ay_4', type: 'writing', baslik: "Endişe Randevusu", desc: "Kaygılanmak için 15 dk ayır, şimdi değil.", sure: "15 dk", rehber: "Gün içinde aklına bir endişe gelirse 'Bunu saat 19:00'daki endişe saatimde düşüneceğim' de ve not al. O saat gelinceye kadar endişelenmeyi ertele." }] },
            { gun: 5, tema: "Topraklanma", aciklama: "Şimdi ve burada ol.", gorevler: [{ id: 'ay_5', type: 'grounding', baslik: "5 Duyu Egzersizi", desc: "Çevrende gördüğün 5 şeyi say.", sure: "2 dk", rehber: "Etrafına bak: Gördüğün 5 şey, dokunabildiğin 4 şey, duyduğun 3 ses, kokladığın 2 koku ve tattığın 1 şey (veya kendinle ilgili sevdiğin 1 özellik) bul." }] },
            { gun: 6, tema: "Tetikleyiciler", aciklama: "Seni neyin başlattığını bul.", gorevler: [{ id: 'ay_6', type: 'writing', baslik: "Tetikleyici Listesi", desc: "Kaygını başlatan 3 durumu yaz.", sure: "5 dk", rehber: "Seni en çok ne tetikliyor? Kalabalık mı, belirsizlik mi, eleştiri mi? Düşmanını tanımak, onu yönetmenin ilk adımıdır." }] },
            { gun: 7, tema: "Güven İnşası", aciklama: "Kendi gücünü hatırla.", gorevler: [{ id: 'ay_7', type: 'affirmation', baslik: "Güç Cümlesi", desc: "'Baş edebilirim' cümlesini tekrarla.", sure: "1 dk", rehber: "Aynanın karşısına geç ve sesli bir şekilde: 'Daha önce de zorlukları aştım, bununla da baş edebilirim. Ben güvendeyim.' de." }] },
            // 2. HAFTA: DÜŞÜNCE YAPISI
            { gun: 8, tema: "Felaket Senaryoları", aciklama: "En kötü ne olabilir?", gorevler: [{ id: 'ay_8', type: 'thinking', baslik: "Gerçeklik Testi", desc: "Korktuğun şeyin olma ihtimali % kaç?", sure: "5 dk", rehber: "Korktuğun senaryoyu yaz. Sonra kendine sor: 'Bunun gerçekleşme ihtimali gerçekten ne kadar?' Genelde zihnimiz %1'lik ihtimali %100 gibi gösterir." }] },
            { gun: 9, tema: "Belirsizlikle Barış", aciklama: "Her şeyi bilemezsin.", gorevler: [{ id: 'ay_9', type: 'meditation', baslik: "Bilinmezlik Meditasyonu", desc: "Kontrol edemediklerini kabul et.", sure: "6 dk", rehber: "Hayattaki her şeyi kontrol edemeyeceğini kabullen. Belirsizlik, kötü bir şey olmak zorunda değil; sürprizlere ve olasılıklara açık olmak demektir." }] },
            { gun: 10, tema: "Ya Hep Ya Hiç", aciklama: "Gri alanları fark et.", gorevler: [{ id: 'ay_10', type: 'writing', baslik: "Alternatif Düşünce", desc: "Olaylara siyah-beyaz bakmayı bırak.", sure: "4 dk", rehber: "Bir hata yaptığında 'Ben tamamen başarısızım' demek yerine, 'Bu sefer hata yaptım ama genelde iyiyim' demeyi dene. Gri tonları gör." }] },
            { gun: 11, tema: "Mükemmeliyetçilik", aciklama: "Hata yapmak insana dair.", gorevler: [{ id: 'ay_11', type: 'action', baslik: "Kasıtlı Hata", desc: "Önemsiz bir şeyi bilerek eksik yap.", sure: "Günlük", rehber: "Bugün bilerek ufak bir hata yap. Mesela bir mesajda yazım hatası bırak veya yatağını toplama. Dünyanın yıkılmadığını görmek seni rahatlatacak." }] },
            { gun: 12, tema: "Sosyal Kaygı", aciklama: "Başkalarının ne düşündüğü.", gorevler: [{ id: 'ay_12', type: 'social', baslik: "Göz Teması", desc: "Bugün biriyle 3 saniye göz teması kur.", sure: "Anlık", rehber: "Marketteki kasiyerle veya yolda gördüğün biriyle 3 saniye göz teması kur ve hafifçe gülümse. İnsanların sandığın kadar yargılayıcı olmadığını fark et." }] },
            { gun: 13, tema: "Geçmişi Bırak", aciklama: "Keşkelerden kurtul.", gorevler: [{ id: 'ay_13', type: 'writing', baslik: "Affetme Mektubu", desc: "Geçmişteki kendine şefkat göster.", sure: "7 dk", rehber: "Geçmişte hata yapan kendine bir mektup yaz. 'O zaman elinden geleni yaptın, seni affediyorum' de." }] },
            { gun: 14, tema: "Gelecek Kaygısı", aciklama: "An'a geri dön.", gorevler: [{ id: 'ay_14', type: 'mindfulness', baslik: "Şu An Nasılsın?", desc: "Şu an, bu saniyede bir sorun var mı?", sure: "1 dk", rehber: "Geleceği düşünmeyi bırak ve şu ana bak. Şu an nefes alıyor musun? Güvende misin? Şu an, bu saniye içinde her şey yolunda." }] },
            // 3. HAFTA: EYLEM VE ALIŞKANLIK
            { gun: 15, tema: "Kaçınmayı Bırak", aciklama: "Korkunun üzerine git.", gorevler: [{ id: 'ay_15', type: 'challenge', baslik: "Cesaret Adımı", desc: "Ertelediğin o aramayı yap.", sure: "5 dk", rehber: "Kaygın yüzünden ertelediğin o telefon görüşmesini veya o işi bugün yap. Sadece 5 dakikanı alacak ve bitince omuzlarından büyük bir yük kalkacak." }] },
            { gun: 16, tema: "Rutinin Gücü", aciklama: "Düzen güven verir.", gorevler: [{ id: 'ay_16', type: 'planning', baslik: "Sabah Rutini", desc: "Yarın için sakin bir rutin planla.", sure: "5 dk", rehber: "Yarın sabah uyanınca telefona bakmak yerine yapacağın ilk 3 şeyi yaz (Örn: Su iç, pencereyi aç, yüzünü yıka)." }] },
            { gun: 17, tema: "Uyku Hijyeni", aciklama: "Zihin dinlenmeli.", gorevler: [{ id: 'ay_17', type: 'health', baslik: "Ekran Diyeti", desc: "Uyumadan 1 saat önce telefonu bırak.", sure: "Akşam", rehber: "Bu akşam telefonunu yatak odasına alma. Mavi ışık olmadan, zihninin doğal olarak yavaşlamasına izin ver." }] },
            { gun: 18, tema: "Hareket Et", aciklama: "Enerjiyi at.", gorevler: [{ id: 'ay_18', type: 'activity', baslik: "Hızlı Yürüyüş", desc: "15 dakika tempolu yürü.", sure: "15 dk", rehber: "Kaygı biriktiğinde bedensel enerjiye dönüşür. 15 dakika hızlı tempoda yürü veya dans et. Adrenalini yak." }] },
            { gun: 19, tema: "Minnet", aciklama: "Odağı pozitife çevir.", gorevler: [{ id: 'ay_19', type: 'writing', baslik: "3 İyi Şey", desc: "Bugün olan 3 güzel şeyi yaz.", sure: "3 dk", rehber: "Bugün hayatında yolunda giden 3 küçük şeyi bul. Güneşin açması, güzel bir kahve veya bir arkadaş sesi olabilir." }] },
            { gun: 20, tema: "Yolculuk Özeti", aciklama: "Ne kadar ilerledin?", gorevler: [{ id: 'ay_20', type: 'review', baslik: "Değişim Listesi", desc: "İlk güne göre ne farklı?", sure: "5 dk", rehber: "İlk güne göre kaygıyı karşılama şeklinde neler değişti? Hangi teknikler sana iyi geldi? Kendi kullanım kılavuzunu oluştur." }] },
            { gun: 21, tema: "Yeni Sen", aciklama: "Kaygıyla dost oldun.", gorevler: [{ id: 'ay_21', type: 'celebration', baslik: "Mezuniyet", desc: "Kendine büyük bir teşekkür et!", sure: "Süresiz", rehber: "Kaygıyı yok etmedin, onu yönetmeyi öğrendin. Bu büyük bir başarı. Kendine sarıl ve bu yolculuğu kutla!" }] }
        ]
    },
    {
        id: 'ozguvenini_yukseltme',
        baslik: "Özgüven & Mutluluk",
        tamBaslik: "Özgüvenini Yükseltme ve İçsel Mutluluk",
        sure: "21 Gün",
        uzmanOnayi: "Klinik Psk. Onaylı",
        ikon: Star,
        bg: "#fef3c7", color: "#d97706",
        aciklama: "İçindeki gücü yeniden keşfetmek, kendini sevmek ve potansiyelini açığa çıkarmak için 21 günlük dönüşüm.",
        gunler: [
            // 1. HAFTA: KENDİNİ TANIMA
            { gun: 1, tema: "Güçlü Yönler", aciklama: "Neyi iyi yapıyorsun?", gorevler: [{ id: 'oy_1', type: 'writing', baslik: "3 Güçlü Özellik", desc: "Kendinde sevdiğin 3 özelliği yaz.", sure: "3 dk", rehber: "Mütevazı olma vakti değil. İyi bir dinleyici misin? Sabırlı mısın? Yaratıcı mısın? Kendinde sevdiğin 3 özelliği yaz." }] },
            { gun: 2, tema: "İç Eleştirmen", aciklama: "O sesi sustur.", gorevler: [{ id: 'oy_2', type: 'thinking', baslik: "Dostuna Ne Derdin?", desc: "Kendine acımasız davrandığında bir dosta ne diyeceğini düşün.", sure: "4 dk", rehber: "İçindeki ses sana 'Başaramazsın' dediğinde ona cevap ver: 'Denediğim için kendimle gurur duyuyorum.' Kendine, en yakın dostuna konuşur gibi konuş." }] },
            { gun: 3, tema: "Beden Dili", aciklama: "Duruşun hislerini değiştirir.", gorevler: [{ id: 'oy_3', type: 'action', baslik: "Güç Duruşu", desc: "2 dk boyunca süper kahraman gibi dik dur.", sure: "2 dk", rehber: "Ayağa kalk, ellerini beline koy, çeneni yukarı kaldır ve derin nefes al. Bu 'Süper Kahraman' duruşu hormonlarını etkileyerek özgüvenini artırır." }] },
            { gun: 4, tema: "Hayır Diyebilmek", aciklama: "Kendini seçmek bencillik değildir.", gorevler: [{ id: 'oy_4', type: 'challenge', baslik: "Küçük Bir Sınır", desc: "Bugün istemediğin bir şeye nazikçe hayır de.", sure: "Günlük", rehber: "Bugün birisi zamanını veya enerjini isteyen bir şey talep ederse ve içinizden gelmiyorsa, nazikçe ama net bir şekilde 'Hayır' de. Açıklama yapmak zorunda değilsin." }] },
            { gun: 5, tema: "Kendini Kutla", aciklama: "Sen değerlisin.", gorevler: [{ id: 'oy_5', type: 'celebration', baslik: "Ayna Egzersizi", desc: "Aynaya bak ve 'Seninle gurur duyuyorum' de.", sure: "1 dk", rehber: "Gözlerinin içine bakarak sesli söyle: 'Seni seviyorum, çabalarını görüyorum ve seninle gurur duyuyorum.'" }] },
            { gun: 6, tema: "Değerlerin", aciklama: "Senin için ne önemli?", gorevler: [{ id: 'oy_6', type: 'writing', baslik: "Değer Listesi", desc: "Hayattaki en önemli 3 değerini yaz.", sure: "5 dk", rehber: "Senin pusulan ne? Dürüstlük mü, özgürlük mü, sevgi mi? Kararlarını bu değerlere göre aldığında kendine güvenin artar." }] },
            { gun: 7, tema: "Öz Bakım", aciklama: "Kendine randevu ver.", gorevler: [{ id: 'oy_7', type: 'action', baslik: "Modi Zamanı", desc: "Sadece sevdiğin bir şeyi yapmak için 1 saat ayır.", sure: "1 Saat", rehber: "Bu 1 saatte kimseye hizmet etme, iş yapma. Sadece sana keyif veren bir şey yap. Kitap oku, banyo yap veya boş boş tavana bak." }] },
            // 2. HAFTA: SOSYAL CESARET
            { gun: 8, tema: "Kıyaslamayı Bırak", aciklama: "Herkesin yolu farklı.", gorevler: [{ id: 'oy_8', type: 'detox', baslik: "Sosyal Medya Molası", desc: "Bugün başkalarının hayatlarını izleme.", sure: "1 Gün", rehber: "Instagram'daki o mükemmel hayatlar sadece birer vitrin. Bugün vitrinlere bakmayı bırak ve kendi dükkanını düzenle." }] },
            { gun: 9, tema: "İltifat Kabul Et", aciklama: "Sen buna layıksın.", gorevler: [{ id: 'oy_9', type: 'social', baslik: "Teşekkür Et", desc: "Bir iltifat aldığında sadece 'Teşekkürler' de, küçümseme.", sure: "Günlük", rehber: "Biri sana 'Çok güzel olmuşsun' derse, 'Yok ya eski kıyafet' deme. Sadece gülümse ve 'Teşekkür ederim' de. Gelen sevgiyi kabul et." }] },
            { gun: 10, tema: "Sesini Duyur", aciklama: "Fikrin önemli.", gorevler: [{ id: 'oy_10', type: 'challenge', baslik: "Fikir Beyanı", desc: "Bir toplantıda veya sohbette fikrini söyle.", sure: "Anlık", rehber: "Bugün bir ortamda sessiz kalmak yerine fikrini söyle. 'Ben şöyle düşünüyorum...' cümlesini kurmak sandığından daha etkili." }] },
            { gun: 11, tema: "Hata Payı", aciklama: "Mükemmel olmak zorunda değilsin.", gorevler: [{ id: 'oy_11', type: 'thinking', baslik: "Hata = Ders", desc: "Son yaptığın hatadan ne öğrendiğini yaz.", sure: "3 dk", rehber: "Hata yapmak beceriksizlik değil, öğrenme sürecidir. Son hatana bak ve 'Buradan ne öğrendim?' diye sor." }] },
            { gun: 12, tema: "Yeni Bir Şey", aciklama: "Konfor alanından çık.", gorevler: [{ id: 'oy_12', type: 'action', baslik: "Yenilik", desc: "Daha önce gitmediğin bir yoldan git veya yeni bir şey ye.", sure: "Günlük", rehber: "Beynini şaşırt. Eve farklı bir yoldan git, hiç dinlemediğin bir müzik türü aç. Yenilik, beynine 'Ben uyum sağlayabilirim' mesajı verir." }] },
            { gun: 13, tema: "Beden Barışı", aciklama: "Bedenin senin evin.", gorevler: [{ id: 'oy_13', type: 'meditation', baslik: "Beden Teşekkürü", desc: "Bedenine seni taşıdığı için teşekkür et.", sure: "5 dk", rehber: "Bedenini eleştirmek yerine ona teşekkür et. Bacaklarına seni taşıdığı için, ellerine dokunabildiği için minnettar ol." }] },
            { gun: 14, tema: "Olumlu Çevre", aciklama: "Enerjini koru.", gorevler: [{ id: 'oy_14', type: 'social', baslik: "Enerji Kontrolü", desc: "Seni düşüren insanlardan bugün uzak dur.", sure: "Günlük", rehber: "Bazı insanlar enerji vampiridir. Bugün modunu düşüren o kişiyle arana mesafe koy veya görüşme." }] },
            // 3. HAFTA: GELECEK İNŞASI
            { gun: 15, tema: "Hedef Belirle", aciklama: "Nereye gidiyorsun?", gorevler: [{ id: 'oy_15', type: 'planning', baslik: "Gelecek Hedefi", desc: "1 yıl sonra nerede olmak istiyorsun?", sure: "5 dk", rehber: "Limitleri kaldır. Her şey mümkün olsaydı 1 yıl sonraki hayatın nasıl görünürdü? Detaylıca yaz." }] },
            { gun: 16, tema: "Ertelemeyi Yen", aciklama: "Şimdi başla.", gorevler: [{ id: 'oy_16', type: 'action', baslik: "5 Dakika Kuralı", desc: "Ertelediğin işe sadece 5 dk başla.", sure: "5 dk", rehber: "Gözünde büyüttüğün o işe sadece 5 dakika ayıracağını söyleyerek başla. Genellikle başlamak en zor kısımdır, gerisi gelir." }] },
            { gun: 17, tema: "Başarısızlık Korkusu", aciklama: "Düşmek yolun parçası.", gorevler: [{ id: 'oy_17', type: 'thinking', baslik: "En Kötü Senaryo", desc: "Başarısız olsan ne olur? Dünyanın sonu mu?", sure: "3 dk", rehber: "Başarısız olursan en kötü ne olur? Muhtemelen hayatta kalırsın ve bir tecrübe edinirsin. Korkuyu mantıkla küçült." }] },
            { gun: 18, tema: "Yardım Et", aciklama: "Vermek güçlü hissettirir.", gorevler: [{ id: 'oy_18', type: 'kindness', baslik: "İyilik Yap", desc: "Birine karşılıksız bir iyilik yap.", sure: "Anlık", rehber: "Bir arkadaşına destek mesajı at, bir sokak hayvanını besle veya birine kapıyı tut. İyilik yapmak öz saygını artırır." }] },
            { gun: 19, tema: "Vizyon Panosu", aciklama: "Hayallerini gör.", gorevler: [{ id: 'oy_19', type: 'creative', baslik: "Hayal Kur", desc: "İstediğin hayatı 2 dk gözünde canlandır.", sure: "2 dk", rehber: "Gözlerini kapat ve kendini en özgüvenli, en mutlu halinde hayal et. Neredesin? Üzerinde ne var? Nasıl hissediyorsun?" }] },
            { gun: 20, tema: "Ben Yeterliyim", aciklama: "Özünü onayla.", gorevler: [{ id: 'oy_20', type: 'affirmation', baslik: "Yeterlilik Mantrası", desc: "'Ben olduğum halimle yeterliyim' diye tekrarla.", sure: "2 dk", rehber: "Dışarıdan bir onaya, başarıya veya unvana ihtiyacın yok. Sen sadece var olduğun için değerlisin." }] },
            { gun: 21, tema: "Kutlama", aciklama: "Dönüşüm tamamlandı.", gorevler: [{ id: 'oy_21', type: 'celebration', baslik: "Kendine Hediye", desc: "Bu süreç için kendini ödüllendir.", sure: "Süresiz", rehber: "Kendinle gurur duy. 21 gün boyunca kendin için çabaladın. Bunu kutla!" }] }
        ]
    },
    {
        id: 'uyku_ritmi',
        baslik: "Uyku ve Huzur",
        tamBaslik: "Sağlıklı Uyku ve Zihinsel Dinlenme",
        sure: "7 Gün",
        uzmanOnayi: "Uyku Koçu Onaylı",
        ikon: Moon,
        bg: "#e0e7ff", color: "#4338ca",
        aciklama: "Sabahları yorgun uyanmaya son. Biyolojik saatini onarmak ve derin uykuya geçmek için 1 haftalık rutin.",
        gunler: [
            { gun: 1, tema: "Kafein Takibi", aciklama: "Vücudu temizle.", gorevler: [{ id: 'uy_1', type: 'health', baslik: "Kafein Saati", desc: "Saat 14:00'ten sonra kahve içme.", sure: "Günlük", rehber: "Kafeinin vücuttan atılması 8-10 saati bulabilir. Bugün saat 14:00'ten sonra kahve veya çay yerine su veya bitki çayı iç." }] },
            { gun: 2, tema: "Mavi Işık", aciklama: "Melatonini koru.", gorevler: [{ id: 'uy_2', type: 'detox', baslik: "Ekran Diyeti", desc: "Yatmadan 1 saat önce telefonları bırak.", sure: "Akşam", rehber: "Telefon ekranındaki mavi ışık beynine 'gündüz oldu uyanık kal' sinyali verir. Yatmadan 1 saat önce tüm ekranları kapat." }] },
            { gun: 3, tema: "Oda Sıcaklığı", aciklama: "Serin ortam uykuyu çağırır.", gorevler: [{ id: 'uy_3', type: 'prep', baslik: "Odayı Havalandır", desc: "Yatmadan önce odanı 5 dk havalandır.", sure: "5 dk", rehber: "Vücut uykuya dalmak için soğumaya ihtiyaç duyar. Odanı serinlet, pencereni açıp temiz hava girmesini sağla." }] },
            { gun: 4, tema: "Zihin Boşaltma", aciklama: "Düşüncelerle yatağa girme.", gorevler: [{ id: 'uy_4', type: 'writing', baslik: "Yarın Listesi", desc: "Yarın yapacaklarını kağıda dök ve zihnini kapat.", sure: "5 dk", rehber: "Yatağa yattığında aklına 'şunu unuttum' gelmesin. Yarın yapacağın 3 önemli şeyi şimdi kağıda yaz ve zihninden çıkar." }] },
            { gun: 5, tema: "Rahatlama", aciklama: "Bedeni gevşet.", gorevler: [{ id: 'uy_5', type: 'meditation', baslik: "Uyku Meditasyonu", desc: "Modi FM'den yağmur sesini açıp dinle.", sure: "10 dk", rehber: "Modi FM'i aç, yağmur sesini seç. Gözlerini kapat ve her nefes verişinde yatağa biraz daha gömüldüğünü hayal et." }] },
            { gun: 6, tema: "Sabah Işığı", aciklama: "Biyolojik saati kur.", gorevler: [{ id: 'uy_6', type: 'action', baslik: "Güneşe Çık", desc: "Uyanır uyanmaz perdeyi aç ve gün ışığı al.", sure: "2 dk", rehber: "Uyandığın ilk 10 dakika içinde gün ışığı görmek, gece daha rahat uyumanı sağlayan melatonin döngüsünü başlatır." }] },
            { gun: 7, tema: "Rutin Oluşumu", aciklama: "Beden saati öğrendi.", gorevler: [{ id: 'uy_7', type: 'planning', baslik: "Uyku Saati", desc: "Bu hafta her gün aynı saatte yatağa gir.", sure: "Haftalık", rehber: "Beden rutinleri sever. Hafta sonu dahil her gün aynı saatte yatıp aynı saatte kalkmaya çalış." }] }
        ]
    },
    {
        id: 'dijital_minimalizm',
        baslik: "Dijital Detoks",
        tamBaslik: "Dijital Minimalizm ve Odaklanma",
        sure: "7 Gün",
        uzmanOnayi: "Verimlilik Uzmanı",
        ikon: Cloud,
        bg: "#d1fae5", color: "#059669",
        aciklama: "Telefona bağımlı kalmadan, anın tadını çıkarmak ve odak süreni artırmak için teknolojiyle arana mesafe koy.",
        gunler: [
            { gun: 1, tema: "Bildirim Temizliği", aciklama: "Dikkatini geri al.", gorevler: [{ id: 'dm_1', type: 'action', baslik: "Sessize Al", desc: "Gereksiz tüm uygulamaların bildirimlerini kapat.", sure: "10 dk", rehber: "Telefon ayarlarına gir. Sadece hayati olanlar (arama, mesaj) dışındaki tüm sosyal medya ve oyun bildirimlerini kapat." }] },
            { gun: 2, tema: "Yemeksiz Telefon", aciklama: "Tadına odaklan.", gorevler: [{ id: 'dm_2', type: 'challenge', baslik: "Ekransız Yemek", desc: "Öğle yemeğinde telefona bakma.", sure: "30 dk", rehber: "Yemeğini yerken telefonunu masaya bile koyma. Sadece yemeğin tadına, kokusuna ve dokusuna odaklan." }] },
            { gun: 3, tema: "Sabah Rutini", aciklama: "Güne bildirimle başlama.", gorevler: [{ id: 'dm_3', type: 'challenge', baslik: "İlk 30 Dakika", desc: "Uyanınca ilk 30 dk telefona dokunma.", sure: "Sabah", rehber: "Alarmı kapatır kapatmaz sosyal medyaya girme. Yüzünü yıka, suyunu iç, camı aç. Dünyaya ekranın arkasından değil, kendi gözlerinle uyan." }] },
            { gun: 4, tema: "Tek Görev", aciklama: "Multitasking yalandır.", gorevler: [{ id: 'dm_4', type: 'work', baslik: "Odak Modu", desc: "1 saat boyunca telefonu ters çevirip çalış.", sure: "1 Saat", rehber: "Çalışırken telefonunu başka odaya veya gözünün görmediği bir yere koy. 1 saat boyunca sadece önündeki işe odaklan." }] },
            { gun: 5, tema: "Sosyal Medya", aciklama: "Bilinçli tüketim.", gorevler: [{ id: 'dm_5', type: 'detox', baslik: "Süre Sınırı", desc: "Bugün sosyal medyada toplam 30 dk'dan az kal.", sure: "Günlük", rehber: "Telefonundaki 'Ekran Süresi' özelliğini kullanarak sosyal medya uygulamalarına günlük 30 dakika sınırı koy." }] },
            { gun: 6, tema: "Doğa Bağlantısı", aciklama: "Ekran yerine yeşil.", gorevler: [{ id: 'dm_6', type: 'activity', baslik: "Telefonsuz Yürüyüş", desc: "Telefonu evde bırakıp 10 dk yürü.", sure: "10 dk", rehber: "Kısa bir yürüyüşe çık ama telefonunu yanına alma. Bildirim gelme ihtimali olmadan yürümenin özgürlüğünü hisset." }] },
            { gun: 7, tema: "Yatak Odası", aciklama: "Mabedini koru.", gorevler: [{ id: 'dm_7', type: 'prep', baslik: "Telefon Dışarı", desc: "Bu gece telefonunu yatak odası dışında şarj et.", sure: "Gece", rehber: "Eski tip bir çalar saat al veya telefonunu kapının dışında şarj et. Yatak odan sadece uyku ve dinlenme alanı olsun." }] }
        ]
    }
];

// --- GÜNCELLENMİŞ VE GENİŞLETİLMİŞ MEDİTASYON LİSTESİ ---
const MEDITASYONLAR = [
    // 1. ANKSİYETE (Mevcut)
    { id: 'anksiyete_ile_basa_cikma', moodId: 'kaygili', baslik: "Anksiyeteyle Başa Çıkma", sure: "7 dk", odak: ["Nefes", "Sakinleşme"], ikon: Zap, bg: "#ede9fe", color: "#7c3aed", aciklama: "Kaygı dalgaları geldiğinde sığınabileceğin bir liman.", kapanisMesaji: "Şu an güvendesin. Bu his geçici.", kediDavranisi: "slow_tail_wrap", sesDosyasi: "audio_anxiety" },

    // 2. UYKU / YORGUNLUK (Mevcut)
    { id: 'uyku_oncesi_sakinlesme', moodId: 'yorgun', baslik: "Uyku Öncesi Sakinleşme", sure: "10 dk", odak: ["Gevşeme", "Uyku"], ikon: Moon, bg: "#e0e7ff", color: "#4f46e5", aciklama: "Günü nazikçe kapat ve zihnini yavaşlat.", kapanisMesaji: "Bugün yeterince çabaladın.", kediDavranisi: "curl_sleep_position", sesDosyasi: "audio_sleep" },

    // --- YENİ EKLENENLER ---

    // 3. ÖFKE
    { id: 'ofke_yangini', moodId: 'ofkeli', baslik: "Ateşi Söndürmek", sure: "5 dk", odak: ["Kontrol", "Soğuma"], ikon: Flame, bg: "#fee2e2", color: "#e11d48", aciklama: "İçindeki öfke enerjisini güvenli bir şekilde serbest bırak.", kapanisMesaji: "Ateş söndü, duman dağılıyor.", kediDavranisi: "stretches", sesDosyasi: "audio_fire" },

    // 4. ÜZGÜN / HÜZÜN
    { id: 'huzunlu_kalp', moodId: 'uzgun', baslik: "Bulutlu Gökyüzü", sure: "8 dk", odak: ["Şefkat", "Kabullenme"], ikon: CloudRain, bg: "#e0f2fe", color: "#0284c7", aciklama: "Hüznü itmek yerine, yağmurun yağmasına izin ver.", kapanisMesaji: "Her yağmurdan sonra güneş açar.", kediDavranisi: "sit_beside", sesDosyasi: "audio_rain" },

    // 5. YALNIZLIK
    { id: 'icteki_dost', moodId: 'yalniz', baslik: "Kendine Dost Ol", sure: "6 dk", odak: ["Öz Sevgi", "Bağ"], ikon: Coffee, bg: "#ffedd5", color: "#ea580c", aciklama: "Yalnızlık hissini, kendinle baş başa kalma keyfine dönüştür.", kapanisMesaji: "Sen, kendinin en iyi arkadaşısın.", kediDavranisi: "purr", sesDosyasi: "audio_coffee" },

    // 6. BUNALMIŞ / STRES
    { id: 'zihin_reset', moodId: 'bunalmis', baslik: "Zihinsel Reset", sure: "4 dk", odak: ["Odaklanma", "Netlik"], ikon: Activity, bg: "#f3f4f6", color: "#4b5563", aciklama: "Çok fazla sekme açık olduğunda, sistemi yeniden başlat.", kapanisMesaji: "Zihnin şimdi daha berrak.", kediDavranisi: "clean_paws", sesDosyasi: "audio_wind" },

    // 7. MUTLU (Pozitif pekiştirme)
    { id: 'sukran_duy', moodId: 'mutlu', baslik: "Şükran Günlüğü", sure: "5 dk", odak: ["Farkındalık", "Neşe"], ikon: Sparkles, bg: "#fff7ed", color: "#d97706", aciklama: "Bu güzel anın tadını çıkar ve kalıcı hale getir.", kapanisMesaji: "Işığın etrafı aydınlatıyor.", kediDavranisi: "playful", sesDosyasi: "audio_birds" },

    // 8. SAKİN (Koruma)
    { id: 'ani_yasamak', moodId: 'sakin', baslik: "Anın İçinde Kal", sure: "10 dk", odak: ["Huzur", "Denge"], ikon: Wind, bg: "#ecfdf5", color: "#059669", aciklama: "Mevcut huzurunu korumak ve derinleştirmek için.", kapanisMesaji: "Denge senin doğal halin.", kediDavranisi: "sleep", sesDosyasi: "audio_ocean" }
];

const ETIKETLER = [
    { id: 'hepsi', ad: 'Hepsi' },
    { id: 'motivasyon', ad: 'Motivasyon' },
    { id: 'anksiyete', ad: 'Anksiyete' },
    { id: 'uyku', ad: 'Uyku' },
    { id: 'iliskiler', ad: 'İlişkiler' },
    { id: 'farkindalik', ad: 'Farkındalık' }
];

// --- GÜNCELLENMİŞ OKUMA KÖŞESİ LİSTESİ (UZMAN İSMİ YOK, SADECE ONAY VAR ✅ + MÜZİK 🎵) ---
const YAZILAR = [
    {
        id: 'yazi_1',
        baslik: "Tükenmişlik Sendromu: Pili Yeniden Şarj Etmek",
        ozet: "Sürekli yorgunluk hissi kaderin değil. Modern çağın hastalığıyla savaşma rehberi.",
        kategori: "REHBER",
        sure: "6 dk",
        icon: BatteryLow,
        etiketler: ['motivasyon', 'farkindalik'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_1.mp3'), 
        icerik: "Sabahları yataktan kalkmak dünyanın en zor işi gibi mi geliyor? Yaptığın işe, okuluna veya hobilerine karşı eski heyecanını yitirdin mi? Tükenmişlik sendromu (Burnout), sadece 'çok çalışmak' ile ilgili değildir; bu, uzun süreli duygusal, fiziksel ve zihinsel bitkinlik halidir.\n\nNeden Olur?\nGenellikle sınırlarımızı koruyamadığımızda, 'hayır' diyemediğimizde ve dinlenmeyi bir ödül değil, 'zaman kaybı' olarak gördüğümüzde başlar. Bedenin sana 'Dur!' diyor ama zihnin onu duymamazlıktan geliyor.\n\nNe Yapmalı?\n1. Dijital Detoks: Günde sadece 1 saat bile olsa bildirimleri kapatmak, beynin dopamin döngüsünü sakinleştirir.\n2. 'Hayır' Deme Sanatı: Enerjini sömüren durumlara sınır koymak, kendine duyduğun saygının bir göstergesidir.\n3. Küçük Zaferler: Devasa hedefler yerine, bugün sadece yatağını topla veya 5 sayfa kitap oku. Başarma hissi, tükenmişliğin en büyük ilacıdır.\n\nUnutma, boş bir bardaktan başkasına su dolduramazsın. Önce kendini beslemelisin."
    },
    {
        id: 'yazi_2',
        baslik: "Erteleme Huyu: Tembellik mi, Korku mu?",
        ozet: "Neden son dakikaya bırakıyoruz? Altındaki psikolojik sebepleri keşfet.",
        kategori: "PSİKOLOJİ",
        sure: "5 dk",
        icon: Brain,
        etiketler: ['motivasyon', 'farkindalik'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_2.mp3'),
        icerik: "Bir işi sürekli erteliyor olman, tembel olduğunu göstermez. Aksine, erteleme (procrastination), bir 'duygu yönetimi' sorunudur. Beynimiz, o işi yaparken hissedeceği zorluktan, başarısızlık korkusundan veya mükemmeliyetçilik baskısından kaçmak ister. Yani aslında işten değil, o işin hissettireceği kötü duygudan kaçıyorsun.\n\nBu Döngüyü Nasıl Kırarız?\nBeynimiz büyük görevleri 'tehdit' olarak algılar. Tehdidi küçültmeliyiz.\n\n• 5 Dakika Kuralı: Kendine 'Bu işi sadece 5 dakika yapacağım, sonra bırakabilirim' de. Genellikle başlamak, bitirmenin %80'idir.\n• Mükemmeli Unut: 'Mükemmel değil, yapılmış olsun' mottosunu benimse. Taslak her zaman boş sayfadan iyidir.\n• Kendine Şefkat Göster: Ertelediğin için kendini suçlamak, stresi artırır ve daha çok ertelemene sebep olur. 'Tamam, erteledim ama şimdi başlıyorum' diyerek sayfayı çevir."
    },
    {
        id: 'yazi_3',
        baslik: "Uyku ve Zihin: Kaliteli Bir Uyku İçin Altın Kurallar",
        ozet: "Sabahları yorgun uyanmaya son. Biyolojik saatini onar.",
        kategori: "SAĞLIK",
        sure: "4 dk",
        icon: Moon,
        etiketler: ['uyku'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_3.mp3'),
        icerik: "Uyku, zihnin gece vardiyasıdır. Sen uyurken beynin gün içinde öğrendiklerini işler, toksinleri temizler ve duygusal dengeyi sağlar. Yetersiz uyku, anksiyete ve depresyon riskini %40 oranında artırabilir.\n\nUyku Hijyeni İçin İpuçları:\n1. Karanlık ve Serin Oda: Melatonin hormonu sadece tam karanlıkta salgılanır. Odanı bir mağara gibi düşün.\n2. Mavi Işık Diyeti: Yatmadan 1 saat önce ekranlara veda et. Telefonun yaydığı mavi ışık, beynine 'gündüz oldu, uyanık kal' sinyali gönderir.\n3. Kafein Saati: Son kahveni saat 14:00'ten önce iç. Kafeinin vücuttan atılması 8-10 saati bulabilir.\n\nİyi bir gün, bir önceki gece başlar. Yastığınla barış, zihninle barış."
    },
    {
        id: 'yazi_4',
        baslik: "Sosyal Anksiyete: Kalabalıklar İçinde Sakin Kalmak",
        ozet: "Başkaları ne der korkusuyla nasıl başa çıkılır?",
        kategori: "İLİŞKİLER",
        sure: "7 dk",
        icon: Users,
        etiketler: ['anksiyete', 'iliskiler'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_4.mp3'),
        icerik: "Bir odaya girdiğinde herkesin sana baktığını, seni yargıladığını hissettiğin oldu mu? Sosyal anksiyete, 'yetersiz görülme' korkusundan beslenir. Sanki sürekli bir sahnedesiniz ve herkes hatanızı bekliyor gibidir.\n\nSpot Işığı Etkisi:\nPsikolojide 'Spotlight Effect' denen bir kavram vardır. Biz kendimizi hayatımızın başrolünde gördüğümüz için, herkesin bizi izlediğini sanırız. Oysa gerçek şu ki; çoğu insan kendi endişeleriyle, kendi kıyafetleriyle veya kendi söyleyecekleriyle o kadar meşguldür ki, sizin küçük hatalarınızı fark etmezler bile.\n\nPratik Çözüm:\nSosyal bir ortamda gerildiğinde odağı 'içeriden' (ben nasıl görünüyorum?) 'dışarıya' (şu an karşımdaki kişi ne anlatıyor, odadaki renkler ne?) çevir. Odağı değiştirmek, kaygının yakıtını keser."
    },
    {
        id: 'yazi_5',
        baslik: "Öz Şefkat: İçindeki Eleştirmeni Sustur",
        ozet: "En yakın arkadaşına davrandığın gibi kendine davranıyor musun?",
        kategori: "FARKINDALIK",
        sure: "5 dk",
        icon: Heart,
        etiketler: ['farkindalik'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_5.mp3'),
        icerik: "Bir arkadaşın hata yaptığında ona 'Ne kadar aptalsın, bunu nasıl yapamadın!' der misin? Muhtemelen hayır. Ona destek olur, 'Herkes hata yapabilir, düzelir' dersin. Peki aynı hatayı sen yaptığında kendine ne diyorsun?\n\nÇoğumuzun içinde acımasız bir iç ses var. Öz şefkat, kendine acımak veya şımartmak değildir. Öz şefkat, zor zamanlarda kendine 'düşman' değil, 'destek' olabilmektir.\n\nEgzersiz:\nKendini eleştirmeye başladığın an dur ve şunu sor: 'Şu an bu durumu yaşayan çok sevdiğim bir arkadaşım olsaydı, ona ne söylerdim?' Cevabını kendine söyle. İyileşme, kendinle kurduğun dostlukla başlar."
    },
    {
        id: 'yazi_6',
        baslik: "Sınır Koymak Bencillik Değildir",
        ozet: "Hayır demek neden bu kadar zor? Kendi bahçeni korumanın yolları.",
        kategori: "SINIRLAR",
        sure: "6 dk",
        icon: ShieldCheck,
        etiketler: ['iliskiler', 'ozguven'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_6.mp3'),
        icerik: "Bazen hayır kelimesi boğazımızda düğümlenir... O anı hepiniz bilirsiniz, eminim. Hani karşınızdaki kişi sizden bir şey ister, içinizden bir ses avazı çıktığı kadar 'Hayır!' diye bağırır ama dudaklarınızdan dökülen kelime o cılız, o istemeyerek çıkan 'Tamam, hallederiz' olur ya... İşte o an boğazda düğümlenen o hissi ben de çok iyi tanıyorum. Sonrasında gelen o kendine kızgınlık, o tükenmişlik hissi yok mu, insanı yiyip bitiriyor. Peki neden yapıyoruz bunu kendimize?\n\nSanırım cevap, çocukluğumuzdan beri zihnimize kazınan o yanlış inançta gizli: 'Eğer hayır dersen, bu seni bencil yapar, insanlar seni sevmez.' Oysa gerçek, inanın bana bunun tam tersi.\n\nDuvar Değil, Kapı İnşa Etmek\nSınır koymak denince aklımıza hemen insanları hayatımızdan çıkarmak ya da aramıza soğuk, aşılmaz duvarlar örmek geliyor. Halbuki sınır koymak, o duvarları örmek değil, evin kapısına bir kilit takmak gibidir. Düşünsenize, kapısı penceresi olmayan, gelen geçenin elini kolunu sallayarak girdiği bir evde ne kadar huzurlu uyuyabilirsiniz? Zihnimiz de, ruhumuz da böyledir işte. Sınırlar, o evin kapısıdır. Bu bencillik değil, düpedüz kendini koruma içgüdüsüdür. Bize hep saçını süpürge etmenin erdem olduğu anlatıldı. Ama bardağınız boşken başkasına su ikram edemezsiniz ki.\n\nİlişkileri İyileştirmek\nKendi enerjimi korumazsam, sevdiklerime ayırdığım zamanın da, onlara gösterdiğim ilginin de bir kalitesi kalmıyor. Yani sınır koyduğunuzda aslında ilişkilerinizi zedelemiyor, tam tersine daha samimi ve dürüst bir zemine oturtuyorsunuz. İlk başlarda o suçluluk duygusu gelip yakana yapışıyor, 'Kötü biri miyim?' diye sorgulatıyor insana. O hisse sadece bir selam verip geçmek lazım.\n\nMazeretlere Sığınmayın\nSürekli açıklama yapma, mazeret uydurma derdi en yorucusu. 'Gelemem çünkü kedim hasta' gibi yalanlara sığınmaya gerek yok. İnanın bana, bazen sadece 'Bugün dinlenmeye ihtiyacım var' demek, hatta sadece 'Hayır' demek bile dünyanın sonu değil. İnsanlar başta şaşırıyor ama zamanla sizin bu kararlı duruşunuza saygı duymaya başlıyorlar.\n\nBugün, o boğazınızda düğümlenen kelimeyi serbest bırakın gitsin. Çünkü sınır koymak bencillik değil, kendi bahçenize, kendi benliğinize duyduğunuz saygının ta kendisidir."
    },
    {
        id: 'yazi_7',
        baslik: "Mükemmeliyetçilik Tuzağı",
        ozet: "Kusursuz olmaya çalışırken hayatı kaçırıyor olabilir misin?",
        kategori: "GELİŞİM",
        sure: "5 dk",
        icon: Sparkles,
        etiketler: ['basari', 'kaygi'],
        onayli: true, // "Psikolog Onaylı" rozeti burada
        muzik: require('./assets/sounds/yazi_7.mp3'),
        icerik: "Mükemmeliyetçilik, çoğumuzun sandığı gibi başarıya giden o altın anahtar ya da bizi zirveye taşıyan o havalı süper güç değil aslında. Daha çok, sırtımızda taşıdığımız tonlarca ağırlıkta, dışarıdan pırıl pırıl görünen ama içindeki insanı ezen çelikten bir zırh gibi. Dışarıdan bakanlar bizi 'ne kadar disiplinli' sanırken, içimizde kopan fırtınaları, o bitmek bilmeyen yetersizlik hissini kimse görmüyor tabii.\n\nİçimizdeki Eleştirmen\nDürüst olalım, hepimizin içinde o acımasız eleştirmen var. Hani şu, 'Ya en iyisini yaparsın ya da hiç yapma' diye fısıldayan o ses. Bu ses yüzünden kaç hayalimiz daha başlamadan rafa kalktı? Mükemmeliyetçilik aslında bize işleri 'daha iyi' yaptırmıyor, çoğu zaman bizi kilitliyor. Erteleme hastalığının en yakın arkadaşı bu çünkü. 'Mükemmel olmayacaksa, hiç başlamayayım daha iyi' diyerek kendimizi sabote ediyoruz.\n\nHata Yapma Korkusu\nBir de şu 'hata yapma korkusu' var ki, en büyük tuzak orada. Oysa hayat, o steril ve kusursuz planlarımızın olduğu bir laboratuvar değil; dağınık, sürprizlerle dolu ve en önemlisi 'deneme yanılma' üzerine kurulu bir oyun alanı. Hata yapmadan öğrenilen, gelişilen tek bir an bile yok tarihte.\n\nİyinin Düşmanı: Mükemmel\nŞunu kabullenmek gerek belki de: 'Mükemmel', aslında 'iyi'nin en büyük düşmanı. O ulaşılmaz zirveye gözümüzü dikip tırmanmaya çalışırken, yolun kenarındaki manzarayı kaçırıyoruz. Kendinize bir iyilik yapın ve o çıtayı biraz aşağı indirin. 'Kusursuz' olmaya çalışmak yerine, sadece 'yapan' ve 'deneyen' biri olmak inanın çok daha özgürleştirici. Bırakın o yazı biraz dağınık kalsın, bırakın ev bazen toplu olmasın. Çünkü kusurlarımız, bizi robotlardan ayıran ve hikayemizi biricik kılan en güzel parçalarımız aslında."
    }
];

// --- İNDİRİLEN DOSYALARLA GÜNCELLENMİŞ SES LİSTESİ ---
const SOUNDSCAPES = [
    { id: 'birds', label: 'Kuş Cıvıltısı', icon: Bird, color: '#84cc16', source: require('./assets/sounds/kus.wav') },
    { id: 'rain', label: 'Yağmur Sesi', icon: CloudRain, color: '#3b82f6', source: require('./assets/sounds/yagmur.wav') },
    { id: 'fire', label: 'Şömine Ateşi', icon: Flame, color: '#f97316', source: require('./assets/sounds/somine.wav') },
    { id: 'ocean', label: 'Okyanus Dalgası', icon: Waves, color: '#06b6d4', source: require('./assets/sounds/okyanus.wav') },
    { id: 'thunder', label: 'Gök Gürültüsü', icon: Zap, color: '#6366f1', source: require('./assets/sounds/gokgurultusu.wav') }
];

const MBTI_QUESTIONS = [
    { id: 1, type: 'EI', text: "Kalabalık ortamlardan sonra kendini yorgun hissedersin." },
    { id: 2, type: 'SN', text: "Gerçeklere ve detaylara, genel teorilerden daha çok odaklanırsın." },
    { id: 3, type: 'TF', text: "Karar verirken mantığın, duygularından daha ağır basar." },
    { id: 4, type: 'JP', text: "Planlı ve düzenli bir hayatı, spontane olmaya tercih edersin." },
];

const BAI_QUESTIONS = [
    "Bedenin herhangi bir yerinde uyuşma veya karıncalanma",
    "Sıcak/ateş basmaları",
    "Bacaklarda titreme",
    "Gevşeyememe",
    "Kötü şeyler olacak korkusu",
    "Kalp çarpıntısı",
    "Nefes darlığı"
];

const BDI_QUESTIONS = [
    {
        cat: "Geleceğe Bakış",
        opts: [
            { val: 0, text: "Gelecek hakkında umutsuz değilim." },
            { val: 1, text: "Gelecek hakkında biraz umutsuzum." },
            { val: 2, text: "Gelecekten beklediğim pek bir şey yok." },
            { val: 3, text: "Gelecek hakkında umutsuzum ve hiçbir şey düzelmeyecek." }
        ]
    },
    {
        cat: "Suçluluk",
        opts: [
            { val: 0, text: "Kendimi suçlu hissetmiyorum." },
            { val: 1, text: "Zaman zaman suçlu hissediyorum." },
            { val: 2, text: "Çoğu zaman suçlu hissediyorum." },
            { val: 3, text: "Kendimi her zaman suçlu hissediyorum." }
        ]
    },
    {
        cat: "Karar Verme",
        opts: [
            { val: 0, text: "Kararlarımı her zamanki gibi verebiliyorum." },
            { val: 1, text: "Karar vermeye çalışırken eskisinden daha çok erteliyorum." },
            { val: 2, text: "Karar vermekte çok zorlanıyorum." },
            { val: 3, text: "Artık hiç karar veremiyorum." }
        ]
    },
    {
        cat: "Enerji",
        opts: [
            { val: 0, text: "Her zamanki kadar enerjik çalışabiliyorum." },
            { val: 1, text: "Bir işe başlamak için fazladan gayret göstermem gerekiyor." },
            { val: 2, text: "Herhangi bir işi yapmak için kendimi çok zorlamam gerekiyor." },
            { val: 3, text: "Hiçbir iş yapamıyorum." }
        ]
    }
];

// --- GARANTİLİ KAWAII KEDİ BİLEŞENİ (HER DUYGU İÇİN AYRI RESİM - KESİN ÇÖZÜM 🐱✨) ---

// --- SADECE GÖRSEL DEĞİŞTİREN KEDİ BİLEŞENİ ---
// =====================

// 1. KALP EFEKTİ (Dokunulduğunda uçan kalpler)

// =====================

const KalpEfekti = ({ offsetX }) => {

    const floatAnim = useRef(new Animated.Value(0)).current;

    const opacityAnim = useRef(new Animated.Value(1)).current;

    const scaleAnim = useRef(new Animated.Value(0.3)).current;



    useEffect(() => {

        Animated.parallel([

            // Yukarı uç

            Animated.timing(floatAnim, {

                toValue: -150,

                duration: 1500,

                useNativeDriver: true,

            }),

            // Kaybol

            Animated.timing(opacityAnim, {

                toValue: 0,

                duration: 1500,

                useNativeDriver: true,

            }),

            // Büyü

            Animated.spring(scaleAnim, {

                toValue: 1,

                friction: 4,

                useNativeDriver: true,

            }),

        ]).start();

    }, []);



    return (

        <Animated.View style={{

            position: 'absolute',

            top: '30%',

            zIndex: 20,

            transform: [

                { translateY: floatAnim },

                { translateX: offsetX },

                { scale: scaleAnim }

            ],

            opacity: opacityAnim,

        }}>

            <Heart size={28} color="#f43f5e" fill="#f43f5e" />

        </Animated.View>

    );

};



// =====================

// 2. DUYGU EFEKTLERİ (Her duygu için farklı overlay)

// =====================

const DuyguEfekti = ({ duyguId }) => {

    // --- MUTLU: Yıldızlar parlıyor ---

    if (duyguId === 'mutlu') {

        return <YildizEfekti />;

    }



    // --- ÜZGÜN: Gözyaşı damlası ---

    if (duyguId === 'uzgun') {

        return <GozyasiEfekti />;

    }



    // --- ÖFKELİ: Kırmızı duman/buhar ---

    if (duyguId === 'ofkeli') {

        return <OfkeDumaniEfekti />;

    }



    // --- KAYGILI: Soru işaretleri ---

    if (duyguId === 'kaygili') {

        return <KaygiEfekti />;

    }



    // --- YORGUN: ZZZ baloncukları ---

    if (duyguId === 'yorgun') {

        return <UykuEfekti />;

    }



    // --- YALNIZ: Mavi parçacıklar ---

    if (duyguId === 'yalniz') {

        return <YalnizlikEfekti />;

    }



    // --- BUNALMIŞ: Dönen çizgiler ---

    if (duyguId === 'bunalmis') {

        return <BunalmisEfekti />;

    }



    // --- SAKİN: Hafif parıltı ---

    if (duyguId === 'sakin') {

        return <HuzurEfekti />;

    }



    return null;

};



// --- YILDIZ EFEKTİ (MUTLU) ---

const YildizEfekti = () => {

    const positions = [

        { x: -80, y: -60 }, { x: 70, y: -40 }, { x: -50, y: 20 },

        { x: 90, y: -80 }, { x: -30, y: -90 }

    ];



    return (

        <>

            {positions.map((pos, i) => {

                const anim = useRef(new Animated.Value(0)).current;

                useEffect(() => {

                    Animated.loop(

                        Animated.sequence([

                            Animated.delay(i * 400),

                            Animated.timing(anim, { toValue: 1, duration: 800, useNativeDriver: true }),

                            Animated.timing(anim, { toValue: 0.2, duration: 800, useNativeDriver: true }),

                        ])

                    ).start();

                }, []);



                return (

                    <Animated.View key={i} style={{

                        position: 'absolute',

                        left: '50%', top: '40%',

                        marginLeft: pos.x, marginTop: pos.y,

                        opacity: anim,

                        transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.2] }) }]

                    }}>

                        <Text style={{ fontSize: 20 }}>✨</Text>

                    </Animated.View>

                );

            })}

        </>

    );

};



// --- GÖZYAŞI EFEKTİ (ÜZGÜN) ---

const GozyasiEfekti = () => {

    const dropAnim1 = useRef(new Animated.Value(0)).current;

    const dropAnim2 = useRef(new Animated.Value(0)).current;



    useEffect(() => {

        // Sol gözyaşı

        Animated.loop(

            Animated.sequence([

                Animated.timing(dropAnim1, { toValue: 1, duration: 2000, useNativeDriver: true }),

                Animated.timing(dropAnim1, { toValue: 0, duration: 0, useNativeDriver: true }),

                Animated.delay(500),

            ])

        ).start();



        // Sağ gözyaşı (gecikmeli)

        setTimeout(() => {

            Animated.loop(

                Animated.sequence([

                    Animated.timing(dropAnim2, { toValue: 1, duration: 2000, useNativeDriver: true }),

                    Animated.timing(dropAnim2, { toValue: 0, duration: 0, useNativeDriver: true }),

                    Animated.delay(800),

                ])

            ).start();

        }, 1000);

    }, []);



    const renderDamla = (anim, offsetX) => (

        <Animated.View style={{

            position: 'absolute',

            left: '50%', top: '35%',

            marginLeft: offsetX,

            opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] }),

            transform: [{

                translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 80] })

            }]

        }}>

            <Text style={{ fontSize: 16 }}>💧</Text>

        </Animated.View>

    );



    return (

        <>

            {renderDamla(dropAnim1, -25)}

            {renderDamla(dropAnim2, 15)}

        </>

    );

};



// --- ÖFKE DUMANI EFEKTİ (ÖFKELİ) ---

const OfkeDumaniEfekti = () => {

    const shakeAnim = useRef(new Animated.Value(0)).current;

    const steamAnim = useRef(new Animated.Value(0)).current;



    useEffect(() => {

        // Titreme

        Animated.loop(

            Animated.sequence([

                Animated.timing(shakeAnim, { toValue: 1, duration: 100, useNativeDriver: true }),

                Animated.timing(shakeAnim, { toValue: -1, duration: 100, useNativeDriver: true }),

                Animated.timing(shakeAnim, { toValue: 0, duration: 100, useNativeDriver: true }),

                Animated.delay(2000),

            ])

        ).start();



        // Buhar

        Animated.loop(

            Animated.sequence([

                Animated.timing(steamAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),

                Animated.timing(steamAnim, { toValue: 0, duration: 0, useNativeDriver: true }),

            ])

        ).start();

    }, []);



    return (

        <>

            {/* Öfke simgeleri */}

            {[-60, 50].map((x, i) => (

                <Animated.View key={i} style={{

                    position: 'absolute',

                    left: '50%', top: '15%',

                    marginLeft: x,

                    opacity: steamAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] }),

                    transform: [{

                        translateY: steamAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -40] })

                    }]

                }}>

                    <Text style={{ fontSize: 18 }}>{i === 0 ? '💢' : '💨'}</Text>

                </Animated.View>

            ))}

        </>

    );

};



// --- KAYGI EFEKTİ (KAYGILI) ---

const KaygiEfekti = () => {

    const positions = [

        { x: -70, y: -70, emoji: '❓' },

        { x: 60, y: -50, emoji: '❗' },

        { x: -40, y: -100, emoji: '❓' },

    ];



    return (

        <>

            {positions.map((pos, i) => {

                const anim = useRef(new Animated.Value(0)).current;

                useEffect(() => {

                    Animated.loop(

                        Animated.sequence([

                            Animated.delay(i * 600),

                            Animated.timing(anim, { toValue: 1, duration: 600, useNativeDriver: true }),

                            Animated.timing(anim, { toValue: 0, duration: 600, useNativeDriver: true }),

                            Animated.delay(1000),

                        ])

                    ).start();

                }, []);



                return (

                    <Animated.View key={i} style={{

                        position: 'absolute',

                        left: '50%', top: '40%',

                        marginLeft: pos.x, marginTop: pos.y,

                        opacity: anim,

                        transform: [{

                            scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] })

                        }, {

                            translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [10, -10] })

                        }]

                    }}>

                        <Text style={{ fontSize: 20 }}>{pos.emoji}</Text>

                    </Animated.View>

                );

            })}

        </>

    );

};



// --- UYKU EFEKTİ (YORGUN) ---

const UykuEfekti = () => {

    const zzz = ['Z', 'z', 'Z'];



    return (

        <>

            {zzz.map((z, i) => {

                const anim = useRef(new Animated.Value(0)).current;

                useEffect(() => {

                    Animated.loop(

                        Animated.sequence([

                            Animated.delay(i * 800),

                            Animated.timing(anim, { toValue: 1, duration: 2500, useNativeDriver: true }),

                            Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),

                        ])

                    ).start();

                }, []);



                return (

                    <Animated.View key={i} style={{

                        position: 'absolute',

                        right: '15%', top: '20%',

                        marginTop: i * -10,

                        opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 0] }),

                        transform: [

                            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -60 - (i * 20)] }) },

                            { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 20 + (i * 10)] }) },

                            { scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.5, 1 + (i * 0.2), 0.8] }) },

                        ]

                    }}>

                        <Text style={{

                            fontSize: 18 + (i * 6),

                            fontWeight: 'bold',

                            color: '#6366f1',

                            opacity: 0.7

                        }}>{z}</Text>

                    </Animated.View>

                );

            })}

        </>

    );

};



// --- YALNIZLIK EFEKTİ (YALNIZ) ---

const YalnizlikEfekti = () => {

    const pulseAnim = useRef(new Animated.Value(0.3)).current;



    useEffect(() => {

        Animated.loop(

            Animated.sequence([

                Animated.timing(pulseAnim, { toValue: 0.6, duration: 3000, useNativeDriver: true }),

                Animated.timing(pulseAnim, { toValue: 0.3, duration: 3000, useNativeDriver: true }),

            ])

        ).start();

    }, []);



    return (

        <Animated.View style={{

            position: 'absolute',

            top: '25%', left: '50%',

            marginLeft: -80,

            width: 160, height: 160,

            borderRadius: 80,

            backgroundColor: '#818cf8',

            opacity: pulseAnim,

            transform: [{

                scale: pulseAnim.interpolate({ inputRange: [0.3, 0.6], outputRange: [1, 1.3] })

            }]

        }} />

    );

};



// --- BUNALMIŞ EFEKTİ (BUNALMIŞ) ---

const BunalmisEfekti = () => {

    const spinAnim = useRef(new Animated.Value(0)).current;



    useEffect(() => {

        Animated.loop(

            Animated.timing(spinAnim, { toValue: 1, duration: 4000, useNativeDriver: true })

        ).start();

    }, []);



    const spin = spinAnim.interpolate({

        inputRange: [0, 1],

        outputRange: ['0deg', '360deg']

    });



    const emojiler = ['😵', '💫', '🌀'];



    return (

        <>

            {emojiler.map((e, i) => {

                const angle = (i * 120) * (Math.PI / 180);

                const radius = 90;

                return (

                    <Animated.View key={i} style={{

                        position: 'absolute',

                        left: '50%', top: '30%',

                        marginLeft: -10,

                        transform: [{ rotate: spin }, { translateX: Math.cos(angle) * radius }, { translateY: Math.sin(angle) * radius }],

                        opacity: 0.7

                    }}>

                        <Text style={{ fontSize: 20 }}>{e}</Text>

                    </Animated.View>

                );

            })}

        </>

    );

};



// --- HUZUR EFEKTİ (SAKİN) ---

const HuzurEfekti = () => {

    const glowAnim = useRef(new Animated.Value(0.2)).current;



    useEffect(() => {

        Animated.loop(

            Animated.sequence([

                Animated.timing(glowAnim, { toValue: 0.5, duration: 4000, useNativeDriver: true }),

                Animated.timing(glowAnim, { toValue: 0.2, duration: 4000, useNativeDriver: true }),

            ])

        ).start();

    }, []);



    return (

        <>

            {/* Yeşilimsi huzur halkası */}

            <Animated.View style={{

                position: 'absolute',

                top: '25%', left: '50%',

                marginLeft: -90,

                width: 180, height: 180,

                borderRadius: 90,

                borderWidth: 2,

                borderColor: '#5eead4',

                opacity: glowAnim,

                transform: [{

                    scale: glowAnim.interpolate({ inputRange: [0.2, 0.5], outputRange: [0.9, 1.1] })

                }]

            }} />

            {/* Yaprak emojileri */}

            {[{ x: -70, y: -50 }, { x: 65, y: -30 }].map((pos, i) => {

                const leafAnim = useRef(new Animated.Value(0)).current;

                useEffect(() => {

                    Animated.loop(

                        Animated.sequence([

                            Animated.delay(i * 1500),

                            Animated.timing(leafAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),

                            Animated.timing(leafAnim, { toValue: 0, duration: 2000, useNativeDriver: true }),

                        ])

                    ).start();

                }, []);

                return (

                    <Animated.View key={i} style={{

                        position: 'absolute',

                        left: '50%', top: '40%',

                        marginLeft: pos.x, marginTop: pos.y,

                        opacity: leafAnim,

                    }}>

                        <Text style={{ fontSize: 16 }}>🍃</Text>

                    </Animated.View>

                );

            })}

        </>

    );

};





// =====================

// 3. ANA KAWAİİ KEDİ BİLEŞENİ

// =====================

const KawaiiKedi = ({ duygu, onSevme }) => {

    const lottieRef = useRef(null);

    const bounceAnim = useRef(new Animated.Value(0)).current;

    const [kalpler, setKalpler] = useState([]);



    // Duyguya göre animasyon hızı ve renk tonu

    const duyguAyarlari = {

        mutlu:    { speed: 1.3, colorFilter: null },

        sakin:    { speed: 0.6, colorFilter: null },

        uzgun:    { speed: 0.4, colorFilter: null },

        ofkeli:   { speed: 1.5, colorFilter: null },

        kaygili:  { speed: 1.2, colorFilter: null },

        yorgun:   { speed: 0.3, colorFilter: null },

        yalniz:   { speed: 0.5, colorFilter: null },

        bunalmis: { speed: 0.8, colorFilter: null },

    };



    const ayar = duyguAyarlari[duygu.id] || { speed: 0.8 };



    // Duygu değiştiğinde animasyonu yeniden başlat

    useEffect(() => {

        lottieRef.current?.reset();

        lottieRef.current?.play();

    }, [duygu.id]);



    // Dokunulduğunda tepki

    const handleDokunma = () => {

        // 1. Zıplama

        Animated.sequence([

            Animated.timing(bounceAnim, {

                toValue: -30,

                duration: 200,

                useNativeDriver: true

            }),

            Animated.spring(bounceAnim, {

                toValue: 0,

                friction: 3,

                tension: 40,

                useNativeDriver: true

            }),

        ]).start();



        // 2. Animasyonu baştan oynat

        lottieRef.current?.reset();

        lottieRef.current?.play();



        // 3. Kalp efekti

        const yeniKalpler = Array.from({ length: 3 }).map((_, i) => ({

            id: Date.now() + i,

            x: (Math.random() * 120) - 60 // -60 ile +60 arası rastgele

        }));

        setKalpler(prev => [...prev, ...yeniKalpler]);



        // Kalpleri 2 saniye sonra temizle

        setTimeout(() => {

            setKalpler(prev => prev.filter(k => !yeniKalpler.find(yk => yk.id === k.id)));

        }, 2000);



        // 4. XP ver

        onSevme(true);

    };



    return (

        <TouchableOpacity

            activeOpacity={0.9}

            onPress={handleDokunma}

            style={{

                marginTop: 20,

                alignItems: 'center',

                justifyContent: 'center',

                width: 280,

                height: 280,

            }}

        >

            {/* Duygu Efektleri (Kedinin arkasında/etrafında) */}

            <DuyguEfekti duyguId={duygu.id} />



            {/* Uçan Kalpler (Dokunulduğunda) */}

            {kalpler.map(kalp => (

                <KalpEfekti key={kalp.id} offsetX={kalp.x} />

            ))}



            {/* Ana Kedi Animasyonu (Lottie) */}

            <Animated.View style={{

                transform: [{ translateY: bounceAnim }],

                zIndex: 10,

            }}>

                <LottieView

                    ref={lottieRef}

                    source={require('./assets/animations/kedi_ana.json')}

                    autoPlay={true}

                    loop={true}

                    speed={ayar.speed}

                    style={{ width: 250, height: 250 }}

                />

            </Animated.View>



            {/* Duygu Mesajı (Kedinin altında) */}

            <View style={{

                marginTop: 8,

                paddingHorizontal: 16,

                paddingVertical: 6,

                backgroundColor: 'rgba(255,255,255,0.8)',

                borderRadius: 20,

                zIndex: 10,

            }}>

                <Text style={{

                    fontSize: 13,

                    fontStyle: 'italic',

                    color: duygu.accent,

                    fontWeight: '600',

                    textAlign: 'center',

                }}>

                    {duygu.mesaj}

                </Text>

            </View>

        </TouchableOpacity>

    );

};



// App.js'in en altına bu bileşeni export etmeyi unutma (eğer ayrı dosyada değilse)
// export default KawaiiKedi;
// --- YARDIMCILAR (DB/AUTH) - GÜNCELLENDİ & GÜVENLİ ---
const saveUserToDB = async (user) => { 
    try { 
        // 1. Önce kullanıcı objesinin içinde UID var mı bak
        // 2. Yoksa, o anki oturum açmış kullanıcıya bak
        const uid = user.uid || auth.currentUser?.uid;
        
        if (!uid) {
            console.log("Kullanıcı Kimliği (UID) bulunamadı, kayıt pas geçildi.");
            return;
        }

        const userRef = doc(db, "users", uid); 
        // uid'yi de veritabanına ekleyelim ki garanti olsun
        await setDoc(userRef, { ...user, uid: uid }, { merge: true }); 
    } catch (e) { 
        console.error("Firebase Kayıt Hatası:", e); 
    } 
};

const getUserFromDB = async () => { 
    try { 
        const uid = auth.currentUser?.uid;
        if (!uid) return null; 
        
        const userRef = doc(db, "users", uid); 
        const docSnap = await getDoc(userRef); 
        return docSnap.exists() ? docSnap.data() : null; 
    } catch (e) { 
        console.error("Firebase Okuma Hatası:", e); 
        return null; 
    } 
};

// Session fonksiyonlarına artık gerek kalmadı çünkü Firebase Auth bunu kendi yapıyor!
// Ama eski kodun bozulmaması için boş fonksiyon olarak bırakabiliriz ya da Auth dinleyicisi ekleriz.
// Şimdilik uyumluluk için loadSession'ı değiştiriyoruz:
const loadSession = async () => { 
    // Firebase zaten oturumu tutuyor, bu yüzden manuel yüklemeye gerek yok.
    // Ancak App içindeki useEffect akışını bozmamak için null dönüyoruz,
    // asıl kontrolü onAuthStateChanged ile yapacağız.
    return null; 
};
const saveSession = async (user) => {}; // Firebase otomatik yapar
const clearSession = async () => {}; // Firebase signOut ile yapar
// --- EKSİK OLAN BİLEŞENLERİN TANIMLARI ---
// --- GEÇİCİ DEMO UYARISI BİLEŞENİ ---
const DemoUyaris = () => (
    <View style={{ paddingVertical: 20, alignItems: 'center', opacity: 0.6 }}>
        <Text style={{ fontSize: 11, color: '#6b7280', fontWeight: '600', textAlign: 'center' }}>
            🚧 Modi şu an Demo Sürümde. Tam sürümde tüm özellikler seninle olacak! 🐾
        </Text>
    </View>
);

// --- BİLEŞENLER (AuthFlow - DÜZELTİLMİŞ: UID GARANTİSİ + ŞİFRE SIFIRLAMA ✅) ---
// --- BİLEŞENLER (AuthFlow - GÖRSELDEKİ TASARIM + TÜM ÖZELLİKLER KORUNDU ✅) ---
const AuthFlow = ({ onLogin }) => {
    const [isLoginView, setIsLoginView] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [authError, setAuthError] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    // Görseldeki "Göz" ikonu için state
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);

    // --- ŞİFRE SIFIRLAMA FONKSİYONU (ÖZELLİK KORUNDU) ---
    const handleForgotPassword = async () => {
        if (!email.trim()) { 
            Alert.alert("Eksik Bilgi ⚠️", "Şifre sıfırlama bağlantısı için lütfen e-posta adresini gir."); 
            return; 
        }
        
        try { 
            await sendPasswordResetEmail(auth, email); 
            Alert.alert("E-posta Gönderildi 📨", "Lütfen gelen kutunu (ve spam klasörünü) kontrol et. Şifreni yenilemen için bir bağlantı gönderdik."); 
            setAuthError(""); 
        } catch (error) { 
            console.log(error);
            if (error.code === 'auth/user-not-found') setAuthError("Bu e-posta adresiyle kayıtlı bir kullanıcı bulunamadı.");
            else if (error.code === 'auth/invalid-email') setAuthError("Geçersiz e-posta formatı.");
            else setAuthError("Bir hata oluştu: " + error.message);
        }
    };

    // --- GİRİŞ / KAYIT FONKSİYONU (UID DÜZELTMESİ KORUNDU) ---
    const handleAction = async () => {
        setAuthError('');
        if (!email || !password) {
            setAuthError("Lütfen tüm alanları doldur.");
            return;
        }

        try {
            let userCredential;
            
            // 1. İşlemi Yap
            if (isLoginView) { 
                userCredential = await signInWithEmailAndPassword(auth, email, password); 
            } else { 
                userCredential = await createUserWithEmailAndPassword(auth, email, password); 
            }
            
            // 2. UID Garantisi (Senin istediğin özellik korundu)
            const safeUser = { 
                name: name || 'Kullanıcı', 
                email: userCredential.user.email, 
                uid: userCredential.user.uid, 
                avatarId: 'soft_01' 
            };
            
            // 3. Login tetikle
            onLogin(safeUser, rememberMe);

        } catch (error) { 
            console.log("Auth Error:", error);
            if (error.code === 'auth/email-already-in-use') setAuthError("Bu e-posta zaten kullanılıyor.");
            else if (error.code === 'auth/invalid-credential' || error.code === 'auth/user-not-found') setAuthError("E-posta veya şifre hatalı.");
            else if (error.code === 'auth/weak-password') setAuthError("Şifre çok zayıf (en az 6 karakter).");
            else setAuthError(error.message); 
        }
    };

    return (
        <SafeAreaView style={{flex:1, justifyContent:'center', alignItems:'center', backgroundColor: '#fff7ed'}}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{width:'100%', alignItems:'center'}}>
                
                {/* Beyaz Kart (Görseldeki Gibi Yuvarlak ve Gölgeli) */}
                <View style={{
                    width: '85%', 
                    backgroundColor: 'white', 
                    paddingVertical: 40, 
                    paddingHorizontal: 24, 
                    borderRadius: 30, 
                    shadowColor: '#fb923c', 
                    shadowOffset: { width: 0, height: 10 }, 
                    shadowOpacity: 0.1, 
                    shadowRadius: 20, 
                    elevation: 10
                }}>
                    
                    {/* Header: Kedi ve Kalp İkonu */}
                    <View style={{alignItems:'center', marginBottom: 30}}>
                        <View style={{ marginBottom: 10 }}>
                            {/* Kedi İkonu (Dolgulu Görünüm) */}
                            <Cat size={80} color="#fb923c" fill="#fb923c" />
                            {/* Kalp İkonu (Kulağın yanında) */}
                            <Heart size={24} color="#f43f5e" fill="#f43f5e" style={{position:'absolute', top:0, right:-10, transform:[{rotate:'15deg'}]}} />
                        </View>
                        <Text style={{fontSize: 28, fontWeight: 'bold', color: '#111827', marginBottom: 5}}>
                            {isLoginView ? 'Tekrar Hoş Geldin' : 'Aramıza Katıl'}
                        </Text>
                        <Text style={{fontSize: 14, color: '#9ca3af'}}>Huzur bazen dört ayaklı 🐾</Text>
                    </View>
                    
                    {/* Hata Mesajı */}
                    {authError ? <Text style={{color:'#ef4444', marginBottom:15, textAlign:'center', fontSize:13, fontWeight:'600'}}>{authError}</Text> : null}
                    
                    {/* Form Alanları */}
                    <View style={{ gap: 16 }}>
                        {!isLoginView && (
                            <TextInput 
                                placeholder="Adın ne olsun?" 
                                value={name} 
                                onChangeText={setName} 
                                style={{backgroundColor: '#f3f4f6', borderRadius: 12, padding: 16, fontSize: 14, color: '#374151'}} 
                                placeholderTextColor="#9ca3af" 
                            />
                        )}
                        
                        <TextInput 
                            placeholder="E-posta Adresi" 
                            value={email} 
                            onChangeText={setEmail} 
                            style={{backgroundColor: '#f3f4f6', borderRadius: 12, padding: 16, fontSize: 14, color: '#374151'}} 
                            autoCapitalize="none" 
                            keyboardType="email-address" 
                            placeholderTextColor="#9ca3af" 
                        />
                        
                        {/* Şifre Alanı (Göz İkonlu) */}
                        <View style={{flexDirection:'row', alignItems:'center', backgroundColor:'#f3f4f6', borderRadius:12, paddingHorizontal:16}}>
                            <TextInput 
                                placeholder="Şifre" 
                                value={password} 
                                onChangeText={setPassword} 
                                style={{flex:1, paddingVertical:16, color:'#374151', fontSize:14}} 
                                secureTextEntry={!isPasswordVisible} 
                                placeholderTextColor="#9ca3af" 
                            />
                            <TouchableOpacity onPress={() => setIsPasswordVisible(!isPasswordVisible)}>
                                {isPasswordVisible ? <EyeOff size={20} color="#9ca3af" /> : <Eye size={20} color="#9ca3af" />}
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Şifremi Unuttum (Görseldeki gibi sağda, şifrenin hemen altında) */}
                    {isLoginView && (
                        <TouchableOpacity onPress={handleForgotPassword} style={{alignSelf:'flex-end', marginTop: 12}}>
                            <Text style={{color:'#f97316', fontWeight:'600', fontSize:12}}>Şifremi Unuttum?</Text>
                        </TouchableOpacity>
                    )}
                    
                    {/* Beni Hatırla (Görseldeki gibi solda, ikonlu) */}
                    {isLoginView && (
                        <TouchableOpacity onPress={() => setRememberMe(!rememberMe)} style={{flexDirection:'row', alignItems:'center', marginTop: 20, marginBottom: 10}}>
                            <View style={{
                                width: 24, height: 24, 
                                borderRadius: 8, 
                                borderWidth: 2, 
                                borderColor: '#fb923c', 
                                backgroundColor: 'white', 
                                marginRight: 10,
                                alignItems:'center', justifyContent:'center'
                            }}>
                                {rememberMe && <PawPrint size={14} color="#fb923c" fill="#fb923c" />}
                            </View>
                            <Text style={{color:'#6b7280', fontWeight:'600', fontSize:14}}>Beni Hatırla</Text>
                        </TouchableOpacity>
                    )}

                    {/* Ana Buton (Turuncu, Tam Genişlik) */}
                    <TouchableOpacity onPress={handleAction} style={{
                        backgroundColor: '#f97316',
                        paddingVertical: 16,
                        borderRadius: 16,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginTop: 10,
                        shadowColor: '#f97316', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4
                    }}>
                        <PawPrint size={20} color="white" fill="white" style={{marginRight:8, opacity:0.8}} />
                        <Text style={{color: 'white', fontSize: 16, fontWeight: 'bold'}}>
                            {isLoginView ? 'Giriş Yap' : 'Kayıt Ol'}
                        </Text>
                    </TouchableOpacity>
                    
                    {/* Alt Link */}
                    <View style={{flexDirection:'row', justifyContent:'center', marginTop: 24}}>
                        <Text style={{color:'#9ca3af', fontSize:14}}>
                            {isLoginView ? "Hesabın yok mu? " : "Zaten üye misin? "} 
                        </Text>
                        <TouchableOpacity onPress={() => { setIsLoginView(!isLoginView); setAuthError(''); }}>
                            <Text style={{color:'#f97316', fontWeight:'bold', fontSize:14}}>
                                {isLoginView ? "Kayıt Ol" : "Giriş Yap"}
                            </Text>
                        </TouchableOpacity>
                    </View>
                    <View style={{ marginTop: 20 }}>
                        <DemoUyaris />
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};
// --- YENİ: SAĞDAN KAYAN MEDİTASYON ÖNERİSİ ---
const MeditationSideDrawer = ({ suggestion, onClose, onStart }) => {
    const slideAnim = useRef(new Animated.Value(width)).current; // Ekranın dışından başla

    useEffect(() => {
        if (suggestion) {
            // Açılma Animasyonu
            Animated.spring(slideAnim, {
                toValue: 0,
                friction: 8,
                tension: 40,
                useNativeDriver: true
            }).start();
        } else {
            // Kapanma Animasyonu
            Animated.timing(slideAnim, {
                toValue: width,
                duration: 300,
                useNativeDriver: true
            }).start();
        }
    }, [suggestion]);

    if (!suggestion) return null;

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {/* Arka planı hafif karartma (Tıklayınca kapanır) */}
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.2)' }} />
            </TouchableWithoutFeedback>

            {/* Sağdan Gelen Panel */}
            <Animated.View style={{
                position: 'absolute',
                top: 0, bottom: 0, right: 0,
                width: width * 0.75, // Ekranın %75'ini kaplasın
                backgroundColor: '#fff7ed', // Uygulama teması (krem/turuncu tonu)
                borderTopLeftRadius: 30,
                borderBottomLeftRadius: 30,
                padding: 24,
                justifyContent: 'center',
                shadowColor: "#000", shadowOffset: { width: -5, height: 0 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 10,
                transform: [{ translateX: slideAnim }]
            }}>
                <TouchableOpacity onPress={onClose} style={{ position: 'absolute', top: 50, right: 20, padding: 10 }}>
                    <X size={24} color="#9a3412" />
                </TouchableOpacity>

                {/* İçerik */}
                <View style={{ alignItems: 'center', marginBottom: 20 }}>
                    <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderWidth: 2, borderColor: '#fdba74' }}>
                        <suggestion.ikon size={40} color="#f97316" />
                    </View>
                    <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#9a3412', textAlign: 'center' }}>Modi Öneriyor 🐾</Text>
                    <Text style={{ fontSize: 14, color: '#c2410c', marginTop: 5, textAlign: 'center' }}>
                        Şu an biraz zorlandığını hissediyorum.
                    </Text>
                </View>

                <View style={{ backgroundColor: 'white', borderRadius: 20, padding: 16, marginBottom: 24 }}>
                    <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937', marginBottom: 6 }}>{suggestion.baslik}</Text>
                    <Text style={{ fontSize: 14, color: '#6b7280', lineHeight: 20 }}>{suggestion.aciklama}</Text>
                    <View style={{ flexDirection: 'row', marginTop: 12, gap: 8 }}>
                        {suggestion.odak.map((tag, i) => (
                            <View key={i} style={{ backgroundColor: '#ffedd5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                                <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#ea580c' }}>{tag}</Text>
                            </View>
                        ))}
                    </View>
                </View>

                <TouchableOpacity
                    onPress={onStart}
                    style={{ backgroundColor: '#f97316', paddingVertical: 16, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, shadowColor: '#f97316', shadowOpacity: 0.3, elevation: 5 }}
                >
                    <Play size={20} color="white" fill="white" />
                    <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Şimdi Başlat ({suggestion.sure})</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={onClose} style={{ marginTop: 16, alignItems: 'center' }}>
                    <Text style={{ color: '#9ca3af', fontWeight: '600' }}>Şimdi değil, teşekkürler</Text>
                </TouchableOpacity>
            </Animated.View>
        </View>
    );
};
// --- YENİ: TOPLULUK VE İYİLİK BİLEŞENLERİ (SIRALAMA DÜZELTİLDİ) ---
const CommunityGoalCard = () => {
    const current = 745000;
    const target = 1000000;
    const progress = current / target;

    return (
        <View style={{ backgroundColor: '#1e1b4b', padding: 16, borderRadius: 20, marginBottom: 16, borderWidth: 1, borderColor: '#312e81' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>🌍 Topluluk Hedefi</Text>
                <View style={{ backgroundColor: '#fbbf24', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 }}>
                    <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#78350f' }}>Ödül: Süper Kedi</Text>
                </View>
            </View>
            <Text style={{ color: '#94a3b8', fontSize: 12, marginBottom: 8 }}>
                Bu ay hepimiz toplam 1 Milyon Balık toplarsak kostüm hediye!
            </Text>
            <View style={{ height: 10, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 5, overflow: 'hidden' }}>
                <View style={{ width: `${progress * 100}%`, height: '100%', backgroundColor: '#4ade80' }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                <Text style={{ color: '#94a3b8', fontSize: 10 }}>{current.toLocaleString()} 🐟</Text>
                <Text style={{ color: '#94a3b8', fontSize: 10 }}>{target.toLocaleString()}</Text>
            </View>
        </View>
    );
};

const AskidaBalikCard = ({ bakiye, onGonder }) => {
    return (
        <View style={{ backgroundColor: '#fff1f2', padding: 16, borderRadius: 20, borderWidth: 1, borderColor: '#fecdd3', marginTop: 16, marginBottom: 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <Heart size={24} color="#e11d48" fill="#e11d48" />
                <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#9f1239' }}>İyilik Yap (Askıda Balık)</Text>
            </View>
            <Text style={{ fontSize: 13, color: '#881337', marginBottom: 12 }}>
                50 Balık harcayarak tanımadığın birine hediye paketi (10 Balık + Motivasyon Kartı) gönder. Ruhuna iyi gelsin.
            </Text>
            <TouchableOpacity
                onPress={onGonder}
                disabled={bakiye < 50}
                style={{
                    backgroundColor: bakiye < 50 ? '#d1d5db' : '#e11d48',
                    padding: 12, borderRadius: 12, alignItems: 'center'
                }}
            >
                <Text style={{ color: 'white', fontWeight: 'bold' }}>
                    {bakiye < 50 ? 'Yetersiz Balık' : 'Hediye Gönder (-50 🐟)'}
                </Text>
            </TouchableOpacity>
        </View>
    );
};

// --- MARKET MODAL (GÜNCELLENDİ: REKLAM İZLE KAZAN BUTONU EKLENDİ) ---
// --- MARKET MODAL (GÜNCELLENDİ: REKLAMLA KİRALA SEÇENEĞİ EKLENDİ 📺) ---
const MarketModal = ({ kapat, bakiye, satinAl, irkDegistir, temaDegistir, mevcutIrk, mevcutTema, envanter, userLevel }) => {
    const [sekme, setSekme] = useState('irklar');
    const ownedBreeds = envanter?.irklar || [];
    const ownedThemes = envanter?.temalar || [];

    return (
        <Modal visible={true} transparent={true} animationType="fade">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' }}>
                <View style={{ width: '90%', height: '85%', backgroundColor: '#FFF8E7', borderRadius: 32, overflow: 'hidden' }}>
                    
                    {/* Header */}
                    <View style={{ padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <ShoppingBag size={20} color="#f97316" />
                            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>Market</Text>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#fff7ed', borderRadius: 12, borderWidth: 1, borderColor: '#fdba74' }}>
                                <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#92400e' }}>{bakiye} 🐟</Text>
                            </View>
                            <TouchableOpacity onPress={kapat} style={{ padding: 6, backgroundColor: '#f3f4f6', borderRadius: 20 }}>
                                <X size={20} color="#4b5563" />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Sekmeler */}
                    <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
                        <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,247,237,0.5)', padding: 4, borderRadius: 16, borderWidth: 1, borderColor: '#ffedd5' }}>
                            <TouchableOpacity onPress={() => setSekme('irklar')} style={{ flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: sekme === 'irklar' ? 'white' : 'transparent', borderRadius: 12 }}>
                                <Text style={{ fontSize: 12, fontWeight: 'bold', color: sekme === 'irklar' ? '#ea580c' : '#9ca3af' }}>Kedi Türleri</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => setSekme('temalar')} style={{ flex: 1, paddingVertical: 12, alignItems: 'center', backgroundColor: sekme === 'temalar' ? 'white' : 'transparent', borderRadius: 12 }}>
                                <Text style={{ fontSize: 12, fontWeight: 'bold', color: sekme === 'temalar' ? '#ea580c' : '#9ca3af' }}>Oda Temaları</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <ScrollView contentContainerStyle={{ padding: 20 }}>
                        {sekme === 'irklar' && (
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
                                {Object.values(IRKLAR).map(i => {
                                    const isOwned = ownedBreeds.includes(i.id);
                                    const isActive = mevcutIrk?.id === i.id;
                                    const isLevelLocked = i.satinalmaTuru !== 'tl' && (userLevel < i.minLevel);
                                    
                                    return (
                                        <View key={i.id} style={{ width: '47%', padding: 12, borderRadius: 16, backgroundColor: 'white', alignItems: 'center', borderWidth: isActive ? 2 : 1, borderColor: isActive ? '#fb923c' : '#f3f4f6', opacity: isLevelLocked ? 0.6 : 1 }}>
                                            <View style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: isOwned ? '#fff7ed' : '#f3f4f6', marginBottom: 8 }}>
                                                {isLevelLocked ? <Lock size={24} color="#9ca3af" /> : <Cat size={32} color={i.renk} />}
                                            </View>
                                            <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#1f2937', marginBottom: 4 }}>{i.ad}</Text>
                                            
                                            {isOwned ? (
                                                <TouchableOpacity onPress={() => irkDegistir(i)} style={{ backgroundColor: isActive ? '#fb923c' : '#e5e7eb', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 }}>
                                                    <Text style={{ fontSize: 10, fontWeight: 'bold', color: isActive ? 'white' : '#374151' }}>{isActive ? 'Seçili' : 'Kullan'}</Text>
                                                </TouchableOpacity>
                                            ) : (
                                                <View style={{ width: '100%', gap: 4 }}>
                                                    {/* Satın Al Butonu */}
                                                    <TouchableOpacity onPress={() => satinAl('irk', i)} disabled={isLevelLocked} style={{ backgroundColor: '#22c55e', paddingVertical: 6, borderRadius: 8, alignItems: 'center' }}>
                                                        <Text style={{ fontSize: 10, fontWeight: 'bold', color: 'white' }}>{isLevelLocked ? `Lvl ${i.minLevel}` : i.fiyat}</Text>
                                                    </TouchableOpacity>
                                                    {/* Kirala Butonu (Sadece parasızlar ve kilitli olmayanlar için) */}
                                                    {!isLevelLocked && i.satinalmaTuru === 'balik' && i.fiyatDegeri > 0 && (
                                                        <TouchableOpacity onPress={() => satinAl('kirala', i)} style={{ backgroundColor: '#6366f1', paddingVertical: 6, borderRadius: 8, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 4 }}>
                                                            <Play size={10} color="white" fill="white" />
                                                            <Text style={{ fontSize: 10, fontWeight: 'bold', color: 'white' }}>Kirala</Text>
                                                        </TouchableOpacity>
                                                    )}
                                                </View>
                                            )}
                                        </View>
                                    )
                                })}
                            </View>
                        )}
                        {/* Temalar kısmı aynı mantıkla güncellenebilir, şimdilik yer tutucu */}
                        {sekme === 'temalar' && <Text style={{textAlign:'center', color:'#9ca3af'}}>Temalar için de aynı kiralama mantığı geçerlidir.</Text>}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};
// --- EKSİK OLAN BLOG DETAY BİLEŞENİ (ÇÖKME DÜZELTİLDİ) ---
// --- BLOG DETAY BİLEŞENİ (GÜNCELLENDİ: UZMAN ONAYI KALDIRILDI) ---
// --- BLOG DETAY BİLEŞENİ (DÜZELTİLDİ: BUTON ARTIK ÇALIŞIYOR VE GÖRSEL TEPKİ VERİYOR) ---
// --- BLOG DETAY BİLEŞENİ (FİNAL: ÖZEL MÜZİK VE YAN YANA BUTON 🎵) ---
const BlogDetay = ({ yazi, kapat, onBegen }) => {
    // İkonu değişkene atayarak JSX hatasını önlüyoruz
    const IconComponent = yazi.icon;

    // Butonun basılıp basılmadığını takip eden yerel durum
    const [isLiked, setIsLiked] = useState(false);

    // --- MÜZİK İÇİN STATE ---
    const [sound, setSound] = useState(null);
    const [isPlaying, setIsPlaying] = useState(false);

    // Müzik Çalma/Durdurma Fonksiyonu
    const handlePlayMusic = async () => {
        try {
            if (sound) {
                if (isPlaying) {
                    await sound.pauseAsync();
                    setIsPlaying(false);
                } else {
                    await sound.playAsync();
                    setIsPlaying(true);
                }
            } else {
                // Her yazının KENDİ müziğini yükle (yazi.muzik)
                if (!yazi.muzik) {
                    Alert.alert("Bilgi", "Bu yazı için henüz müzik eklenmemiş.");
                    return;
                }
                const { sound: newSound } = await Audio.Sound.createAsync(
                    yazi.muzik, 
                    { shouldPlay: true, isLooping: true, volume: 0.5 }
                );
                setSound(newSound);
                setIsPlaying(true);
            }
        } catch (error) {
            console.log("Müzik çalma hatası:", error);
            Alert.alert("Hata", "Müzik dosyası yüklenemedi.");
        }
    };

    // Sayfa kapandığında müziği durdur ve hafızadan sil
    useEffect(() => {
        return () => {
            if (sound) {
                sound.unloadAsync();
            }
        };
    }, [sound]);

    // Pati bırakma fonksiyonu
    const handlePatiBirak = () => {
        if (!isLiked) {
            setIsLiked(true); 
            onBegen(); 
            Alert.alert("Harika! 🐾", "Bu yazıya pati bıraktın ve 5 XP kazandın."); 
        }
    };

    return (
        <Modal visible={true} animationType="slide">
            <SafeAreaView style={{ flex: 1, backgroundColor: '#FDFBF7' }}>
                {/* Header */}
                <View style={{ flexDirection: 'row', padding: 20, borderBottomWidth: 1, borderColor: '#f3f4f6', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'white' }}>
                    <TouchableOpacity onPress={kapat} style={{ padding: 8, backgroundColor: '#f3f4f6', borderRadius: 20 }}>
                        <ArrowLeft size={24} color="#4b5563" />
                    </TouchableOpacity>
                    <Text style={{ fontWeight: 'bold', color: '#9ca3af', letterSpacing: 1, fontSize: 12 }}>OKUMA MODU</Text>
                    <View style={{ width: 40 }} />
                </View>

                {/* İçerik Scroll */}
                <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 120 }}>

                    {/* Kategori Badge */}
                    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, backgroundColor: '#fef3c7', borderRadius: 8, marginBottom: 12 }}>
                        <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#92400e' }}>{yazi.kategori.toUpperCase()}</Text>
                    </View>

                    {/* Başlık */}
                    <Text style={{ fontSize: 26, fontWeight: '800', color: '#1f2937', marginBottom: 16, lineHeight: 34 }}>
                        {yazi.baslik}
                    </Text>

                    {/* Meta Bilgiler Alanı (Süre ve Müzik Butonu Burada Yan Yana) */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 24, flexWrap:'wrap', gap: 10 }}>
                        
                        {/* İkon Kutusu */}
                        <View style={{ padding: 8, backgroundColor: '#fff', borderRadius: 20, borderWidth: 1, borderColor: '#e5e7eb' }}>
                            <IconComponent size={18} color="#6b7280" />
                        </View>

                        {/* Süre */}
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <BookOpen size={14} color="#9ca3af" />
                            <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#6b7280' }}>{yazi.sure} okuma</Text>
                        </View>

                        {/* Ayırıcı Nokta */}
                        <View style={{width: 4, height: 4, borderRadius: 2, backgroundColor:'#d1d5db'}} />

                        {/* 🎵 MÜZİK BUTONU (HEMEN YANINDA) */}
                        <TouchableOpacity 
                            onPress={handlePlayMusic}
                            style={{ 
                                flexDirection: 'row', 
                                alignItems: 'center', 
                                backgroundColor: isPlaying ? '#f0fdfa' : '#f1f5f9', // Çalarken yeşilimsi, dururken gri
                                paddingHorizontal: 12, 
                                paddingVertical: 6,
                                borderRadius: 16, 
                                borderWidth: 1, 
                                borderColor: isPlaying ? '#2dd4bf' : '#e2e8f0',
                                gap: 6
                            }}
                        >
                            {isPlaying ? (
                                <Pause size={14} color={isPlaying ? '#0f766e' : '#64748b'} fill={isPlaying ? '#0f766e' : '#64748b'} />
                            ) : (
                                <Play size={14} color="#64748b" fill="#64748b" />
                            )}
                            <Text style={{ 
                                fontWeight: 'bold', 
                                fontSize: 12, 
                                color: isPlaying ? '#0f766e' : '#64748b' 
                            }}>
                                {isPlaying ? "Çalıyor" : "Eşlik Et"}
                            </Text>
                        </TouchableOpacity>

                    </View>

                    {/* Metin İçeriği */}
                    <Text style={{ fontSize: 17, lineHeight: 28, color: '#374151', textAlign: 'left' }}>
                        {yazi.icerik}
                    </Text>

                </ScrollView>

                {/* Alt Sabit Buton */}
                <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 30, alignItems: 'center', backgroundColor: 'rgba(253,251,247,0.95)', borderTopWidth: 1, borderColor: '#f3f4f6' }}>
                    <TouchableOpacity
                        onPress={handlePatiBirak}
                        disabled={isLiked}
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                            paddingHorizontal: 32,
                            paddingVertical: 16,
                            backgroundColor: isLiked ? '#ffe4e6' : '#111827', 
                            borderRadius: 30,
                            shadowColor: '#000',
                            shadowOpacity: 0.1,
                            elevation: 5
                        }}
                    >
                        <PawPrint size={20} color={isLiked ? '#f43f5e' : 'white'} />
                        <Text style={{ fontWeight: 'bold', color: isLiked ? '#f43f5e' : 'white' }}>
                            {isLiked ? 'Pati Bırakıldı' : 'Pati Bırak'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        </Modal>
    );
};
// --- ÇARK BİLEŞENİ SONU ---
// --- YENİ: TOPLULUK VE İYİLİK BİLEŞENLERİ ---
// --- MARKET MODAL (DÜZELTİLDİ: SIRALAMA HATASI GİDERİLDİ) ---
// --- DUYGU ÇARKI (BURADA KALACAK) ---
// --- DUYGU ÇARKI (BURADA KALACAK) ---
// --- DUYGU ÇARKI (DÜZELTİLDİ) ---
const MoodWheelSelector = ({ visible, onClose, onSelect }) => {
    const moods = Object.values(DUYGULAR);
    const radius = 120; // Yarıçap
    const [animation] = useState(new Animated.Value(0));

    useEffect(() => {
        if (visible) {
            Animated.spring(animation, { toValue: 1, friction: 5, useNativeDriver: true }).start();
        } else {
            Animated.timing(animation, { toValue: 0, duration: 200, useNativeDriver: true }).start();
        }
    }, [visible]);

    if (!visible) return null;

    return (
        <Modal transparent visible={visible} animationType="none">
            <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}>
                {/* Dokunma Algılayıcı Eklendi */}
                <TouchableWithoutFeedback onPress={onClose}>
                    <View style={StyleSheet.absoluteFill} />
                </TouchableWithoutFeedback>

                {/* Main Center Button */}
                <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: '#f97316', alignItems: 'center', justifyContent: 'center', zIndex: 10, shadowColor: '#f97316', shadowOpacity: 0.5, elevation: 10 }}>
                    <Sparkles size={32} color="white" />
                </View>

                {/* Radial Moods */}
                {moods.map((mood, index) => {
                    const angle = (index * (360 / moods.length)) * (Math.PI / 180);
                    const translateX = animation.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, Math.cos(angle) * radius]
                    });
                    const translateY = animation.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, Math.sin(angle) * radius]
                    });

                    return (
                        <Animated.View key={mood.id} style={{
                            position: 'absolute',
                            transform: [{ translateX }, { translateY }, { scale: animation }],
                            zIndex: 5
                        }}>
                            <TouchableOpacity
                                onPress={() => { onClose(); onSelect(mood); }}
                                style={{
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: 80, height: 80,
                                    backgroundColor: 'white',
                                    borderRadius: 20,
                                    borderWidth: 1, borderColor: mood.bg,
                                    shadowColor: '#000', shadowOpacity: 0.1, elevation: 5
                                }}
                            >
                                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: mood.bg, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
                                    <mood.Icon size={20} color={mood.accent} />
                                </View>
                                <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#374151' }}>{mood.etiket}</Text>
                            </TouchableOpacity>
                        </Animated.View>
                    );
                })}

                <Text style={{ position: 'absolute', bottom: 100, fontSize: 16, fontWeight: 'bold', color: '#6b7280' }}>Bugün nasıl hissediyorsun?</Text>
            </View>
        </Modal>
    );
};

// 2. TAKVİM SAYFASI
// 2. TAKVİM SAYFASI (AYLIK GÖRÜNÜM - GÜNCELLENDİ)
const TakvimSayfasi = ({ moodHistory }) => {
    const date = new Date();
    const year = date.getFullYear();
    const month = date.getMonth(); // 0 = Ocak, 11 = Aralık

    // Ay İsimleri
    const monthNames = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

    // Ayın kaç çektiğini ve hangi gün başladığını bulma
    // Ayın 1. günü haftanın kaçıncı günü? (0: Pazar ... 6: Cumartesi)
    const firstDayIndex = new Date(year, month, 1).getDay();
    // Pazartesi'den başlatmak için (Pazar'ı 6, diğerlerini -1 yapıyoruz)
    const startingEmptyDays = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
    // Bu ay kaç gün çekiyor?
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Takvim ızgarası için dizi oluştur (Boşluklar + Günler)
    const calendarArray = [];
    for (let i = 0; i < startingEmptyDays; i++) calendarArray.push(null);
    for (let i = 1; i <= daysInMonth; i++) calendarArray.push(i);

    return (
        <ScrollView contentContainerStyle={{ padding: 24, flexGrow: 1 }}>
            {/* AY VE YIL BAŞLIĞI */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 24 }}>
                <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#1f2937' }}>
                    {monthNames[month]} {year}
                </Text>
            </View>

            {/* HAFTANIN GÜNLERİ BAŞLIKLARI */}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
                {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((day, index) => (
                    <Text key={index} style={{ width: '13%', textAlign: 'center', color: '#9ca3af', fontWeight: 'bold', fontSize: 12 }}>
                        {day}
                    </Text>
                ))}
            </View>

            {/* TAKVİM IZGARASI (GRID) */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start' }}>
                {calendarArray.map((day, index) => {
                    if (!day) {
                        // Boş kutu (Ayın başlamadığı günler)
                        return <View key={`empty-${index}`} style={{ width: '14.28%', aspectRatio: 1 }} />;
                    }

                    // Tarihi ISO formatına çevir (YYYY-MM-DD) -> Eşleşme için
                    // Aylar 0 tabanlı olduğu için +1 ekliyoruz, tek hanelilerin başına 0 koyuyoruz
                    const isoDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

                    // Bu tarihte bir duygu kaydı var mı?
                    const moodId = moodHistory[isoDate];
                    const moodColor = moodId ? getMoodColorForCalendar(moodId) : 'white';
                    const hasMood = !!moodId;
                    const isToday = day === date.getDate();

                    return (
                        <View key={index} style={{ width: '14.28%', aspectRatio: 1, padding: 4 }}>
                            <View style={{
                                flex: 1,
                                alignItems: 'center',
                                justifyContent: 'center',
                                borderRadius: 12,
                                backgroundColor: moodColor,
                                borderWidth: hasMood ? 0 : (isToday ? 2 : 1), // Bugünse kalın çerçeve
                                borderColor: isToday ? '#f97316' : '#e5e7eb',
                                shadowColor: "#000", shadowOpacity: hasMood ? 0.1 : 0, shadowRadius: 2, elevation: hasMood ? 2 : 0
                            }}>
                                <Text style={{
                                    fontSize: 12,
                                    fontWeight: 'bold',
                                    color: hasMood ? 'white' : (isToday ? '#f97316' : '#374151')
                                }}>
                                    {day}
                                </Text>
                            </View>
                        </View>
                    );
                })}
            </View>

            {/* MODİ'NİN NOTU */}
            <View style={{ marginTop: 30, padding: 20, backgroundColor: '#fef3c7', borderRadius: 16 }}>
                <Text style={{ fontWeight: 'bold', color: '#92400e' }}>Modi'nin Notu:</Text>
                <Text style={{ color: '#b45309', marginTop: 5 }}>
                    Her gün yeni bir başlangıçtır. Duygularını takip etmek, kendine şefkat göstermenin en güzel yoludur. 🐾
                </Text>
            </View>
            <DemoUyaris />
        </ScrollView>
    );
};

// 3. GÜNCELLENMİŞ BLOG EKRANI (Filtreleme ve Etiketli Paylaşım Dahil)
// 3. GÜNCELLENMİŞ BLOG EKRANI (Filtreleme ve Yeni Okuma Köşesi Tasarımı)
const BlogEkrani = ({ posts, onPostSubmit, user, showToast, onYaziTikla, addXP }) => {
    const [activeTab, setActiveTab] = useState('duvar'); // 'duvar' veya 'okuma'
    const [selectedTag, setSelectedTag] = useState('hepsi');
    const [text, setText] = useState('');

    // --- FİLTRELEME MANTIĞI ---
    const filteredPosts = selectedTag === 'hepsi'
        ? posts
        : posts.filter(post => post.tag === selectedTag || post.tag === 'genel');

    const filteredArticles = selectedTag === 'hepsi'
        ? YAZILAR
        : YAZILAR.filter(y => y.etiketler.includes(selectedTag));

    // Avatar bulucu yardımcı fonksiyon
    const getAvatarIcon = (avatarId) => {
        const found = Object.values(AVATARLAR).flat().find(a => a.id === avatarId);
        return found ? found.icon : User;
    };

    return (
        <View style={{ flex: 1, padding: 20 }}>
            <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#1f2937', marginBottom: 16 }}>Keşfet ve Paylaş 🌍</Text>

            {/* Üst Sekmeler (Tab Switcher) */}
            <View style={{ flexDirection: 'row', backgroundColor: '#e0e7ff', borderRadius: 16, padding: 4, marginBottom: 16 }}>
                <TouchableOpacity
                    onPress={() => setActiveTab('duvar')}
                    style={{ flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 14, backgroundColor: activeTab === 'duvar' ? 'white' : 'transparent', shadowColor: '#000', shadowOpacity: activeTab === 'duvar' ? 0.1 : 0 }}
                >
                    <Text style={{ fontWeight: 'bold', color: activeTab === 'duvar' ? '#4f46e5' : '#6b7280' }}>Topluluk Duvarı</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    onPress={() => setActiveTab('okuma')}
                    style={{ flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 14, backgroundColor: activeTab === 'okuma' ? 'white' : 'transparent', shadowColor: '#000', shadowOpacity: activeTab === 'okuma' ? 0.1 : 0 }}
                >
                    <Text style={{ fontWeight: 'bold', color: activeTab === 'okuma' ? '#4f46e5' : '#6b7280' }}>Okuma Köşesi</Text>
                </TouchableOpacity>
            </View>

            {/* Etiketler (Yatay Scroll) */}
            <View style={{ height: 50, marginBottom: 10 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 20, alignItems: 'center' }}>
                    {ETIKETLER.map(etiket => (
                        <TouchableOpacity
                            key={etiket.id}
                            onPress={() => setSelectedTag(etiket.id)}
                            style={{
                                paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginRight: 8,
                                backgroundColor: selectedTag === etiket.id ? '#4f46e5' : 'white',
                                borderWidth: 1, borderColor: selectedTag === etiket.id ? '#4f46e5' : '#e5e7eb'
                            }}
                        >
                            <Text style={{ fontSize: 12, fontWeight: 'bold', color: selectedTag === etiket.id ? 'white' : '#6b7280' }}>#{etiket.ad}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            {/* İÇERİK ALANI */}
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 80 }}>

                {/* --- TOPLULUK DUVARI --- */}
                {activeTab === 'duvar' && (
                    <>
                        <View style={styles.postInputCard}>
                            <TextInput
                                placeholder={`Bugün ${selectedTag === 'hepsi' ? 'genel' : selectedTag} hakkında ne düşünüyorsun, ${user.name}?`}
                                multiline
                                style={{ marginBottom: 10, maxHeight: 100, color: '#374151' }}
                                placeholderTextColor="#9ca3af"
                                value={text}
                                onChangeText={setText}
                            />
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Text style={{ fontSize: 10, color: '#9ca3af' }}>
                                    Paylaşım: <Text style={{ fontWeight: 'bold', color: '#4f46e5' }}>#{selectedTag === 'hepsi' ? 'Genel' : ETIKETLER.find(e => e.id === selectedTag)?.ad}</Text>
                                </Text>
                                <TouchableOpacity
                                    onPress={() => {
                                        if (text.trim()) {
                                            onPostSubmit(text, user.avatarId, selectedTag);
                                            if (addXP) addXP(5);
                                            setText('');
                                            showToast("Paylaşıldı!");
                                        }
                                    }}
                                    style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#4f46e5', borderRadius: 20 }}
                                >
                                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Paylaş</Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {filteredPosts.length === 0 ? (
                            <View style={{ alignItems: 'center', marginTop: 20 }}>
                                <Text style={{ color: '#9ca3af' }}>Bu etikette henüz paylaşım yok. İlk sen ol! 🐾</Text>
                            </View>
                        ) : (
                            filteredPosts.map(post => {
                                const PostIcon = getAvatarIcon(post.avatarId);
                                return (
                                    <View key={post.id} style={styles.postCard}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                                <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#e0e7ff', alignItems: 'center', justifyContent: 'center' }}>
                                                    <PostIcon size={20} color="#4338ca" />
                                                </View>
                                                <View>
                                                    <Text style={{ fontSize: 10, color: '#9ca3af' }}>{post.timeAgo}</Text>
                                                    <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#6366f1' }}>#{post.tag}</Text>
                                                </View>
                                            </View>
                                        </View>
                                        <Text style={{ color: '#374151', fontSize: 14, lineHeight: 20 }}>{post.text}</Text>
                                    </View>
                                );
                            })
                        )}
                    </>
                )}

                {/* --- OKUMA KÖŞESİ (YENİ TASARIM BURADA) --- */}
                {activeTab === 'okuma' && (
                    <View style={{ gap: 16 }}>
                        {filteredArticles.map(yazi => (
                            <TouchableOpacity
                                key={yazi.id}
                                onPress={() => onYaziTikla(yazi)}
                                style={{
                                    backgroundColor: 'white',
                                    borderRadius: 24,
                                    padding: 20,
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    shadowColor: '#000',
                                    shadowOffset: { width: 0, height: 4 },
                                    shadowOpacity: 0.05,
                                    shadowRadius: 10,
                                    elevation: 3,
                                    borderWidth: 1,
                                    borderColor: '#f0fdfa'
                                }}
                            >
                                {/* SOL: BÜYÜK İKON KUTUSU */}
                                <View style={{
                                    width: 60,
                                    height: 60,
                                    borderRadius: 20,
                                    backgroundColor: '#ffedd5',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginRight: 16
                                }}>
                                    <yazi.icon size={28} color="#ea580c" strokeWidth={2} />
                                </View>

                                {/* ORTA: İÇERİK BİLGİSİ */}
                                <View style={{ flex: 1, gap: 6 }}>
                                    <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#1f2937', lineHeight: 22 }}>
                                        {yazi.baslik}
                                    </Text>

                                    {yazi.onayli && (
                                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                            <ShieldCheck size={14} color="#0d9488" />
                                            <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#0d9488' }}>Psikolog Onaylı</Text>
                                        </View>
                                    )}

                                    <Text numberOfLines={2} style={{ fontSize: 13, color: '#6b7280', lineHeight: 18 }}>
                                        {yazi.ozet}
                                    </Text>

                                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                                        <BookOpen size={14} color="#9ca3af" style={{ marginRight: 6 }} />
                                        <Text style={{ fontSize: 12, color: '#9ca3af', fontWeight: '600' }}>{yazi.sure} okuma</Text>
                                    </View>
                                </View>

                                {/* SAĞ: YÖN OKU */}
                                <View style={{ marginLeft: 8 }}>
                                    <ChevronRight size={20} color="#d1d5db" />
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
                <DemoUyaris />
            </ScrollView>
        </View>
    );
};


// 4. MEDİTASYON OYNATICI (SAYAÇLI VE GÖRSEL TASARIMLI VERSİYON)
const MeditasyonOynatici = ({ meditasyon, kapat, onTamamla }) => {
    // Süreyi sayıya çevir (Örn: "7 dk" -> 7)
    const durationMinutes = parseInt(meditasyon.sure);
    // Toplam saniye (Örn: 7 * 60 = 420)
    const totalSeconds = durationMinutes * 60;

    const [isPlaying, setIsPlaying] = useState(false);
    const [timeLeft, setTimeLeft] = useState(totalSeconds);

    // Sayaç Mantığı
    useEffect(() => {
        let interval = null;
        if (isPlaying && timeLeft > 0) {
            interval = setInterval(() => {
                setTimeLeft((prev) => prev - 1);
            }, 1000);
        } else if (timeLeft === 0) {
            setIsPlaying(false);
            onTamamla(); // Süre bitince XP ver
        }
        return () => clearInterval(interval);
    }, [isPlaying, timeLeft]);

    // Zamanı Formatla (mm:ss)
    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    };

    // İlerleme Oranı (Çember için)
    const progress = (totalSeconds - timeLeft) / totalSeconds;
    const circumference = 2 * Math.PI * 100; // r=100

    return (
        <Modal visible={true} animationType="slide">
            {/* Arka plan: Görseldeki açık lavanta/mavi tonu */}
            <SafeAreaView style={{ flex: 1, backgroundColor: '#eef2ff' }}>

                {/* KAPAT BUTONU (SOL ÜST) */}
                <TouchableOpacity
                    onPress={kapat}
                    style={{
                        position: 'absolute', top: 60, left: 24, zIndex: 10,
                        width: 44, height: 44, borderRadius: 22,
                        backgroundColor: 'white', alignItems: 'center', justifyContent: 'center',
                        shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 5, elevation: 2
                    }}
                >
                    <X size={24} color="#374151" />
                </TouchableOpacity>

                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 }}>

                    {/* BAŞLIK VE AÇIKLAMA */}
                    <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#1f2937', textAlign: 'center', marginBottom: 12 }}>
                        {meditasyon.baslik}
                    </Text>
                    <Text style={{ fontSize: 16, color: '#6b7280', textAlign: 'center', marginBottom: 50, lineHeight: 22, paddingHorizontal: 20 }}>
                        {meditasyon.aciklama}
                    </Text>

                    {/* DAİRESEL SAYAÇ (SVG İLE - DİNAMİK) */}
                    <View style={{ alignItems: 'center', justifyContent: 'center', marginBottom: 40 }}>
                        <Svg height="240" width="240" viewBox="0 0 240 240">
                            {/* Dış Halka (Sabit Beyaz) */}
                            <Circle
                                cx="120"
                                cy="120"
                                r="100"
                                fill="white"
                                shadowColor="#000" shadowOpacity={0.05} shadowRadius={10}
                            />
                            {/* İlerleme Çubuğu (Hareketli Mavi Yay) */}
                            <Circle
                                cx="120"
                                cy="120"
                                r="100"
                                stroke="#6366f1" // İndigo Rengi
                                strokeWidth="6"
                                strokeDasharray={`${circumference * progress} ${circumference}`}
                                strokeLinecap="round"
                                rotation="-90"
                                origin="120, 120"
                                fill="none"
                            />
                        </Svg>

                        {/* Ortadaki Dinamik Süre Yazısı */}
                        <View style={{ position: 'absolute', alignItems: 'center' }}>
                            <Text style={{ fontSize: 48, fontWeight: 'bold', color: '#1f2937' }}>
                                {Math.floor(timeLeft / 60)}
                                <Text style={{ fontSize: 24, fontWeight: '400' }}> dk </Text>
                                {timeLeft % 60 < 10 ? '0' : ''}{timeLeft % 60}
                            </Text>
                            <Text style={{ fontSize: 16, color: '#9ca3af', marginTop: -5 }}>kalan süre</Text>
                        </View>
                    </View>

                    {/* ETİKETLER (NEFES, SAKİNLEŞME) */}
                    <View style={{ flexDirection: 'row', gap: 12, marginBottom: 80 }}>
                        {meditasyon.odak.map((tag, i) => (
                            <View key={i} style={{ backgroundColor: '#c7d2fe', paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20 }}>
                                <Text style={{ color: '#4338ca', fontWeight: 'bold', fontSize: 14 }}>{tag}</Text>
                            </View>
                        ))}
                    </View>

                    {/* BÜYÜK OYNAT/DURDUR BUTONU */}
                    <TouchableOpacity
                        onPress={() => setIsPlaying(!isPlaying)}
                        style={{
                            width: 80, height: 80, borderRadius: 40,
                            backgroundColor: '#5b5dbd', // Koyu Mor/Mavi
                            alignItems: 'center', justifyContent: 'center',
                            shadowColor: "#5b5dbd", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.4, shadowRadius: 20, elevation: 10
                        }}
                    >
                        {isPlaying ? (
                            <Pause size={32} color="white" fill="white" />
                        ) : (
                            <Play size={32} color="white" fill="white" style={{ marginLeft: 4 }} />
                        )}
                    </TouchableOpacity>

                </View>
            </SafeAreaView>
        </Modal>
    );
};

// --- YENİ ÖZEL BİLEŞEN: MIRMIR NEFESİ (4-4-4 TEKNİĞİ) ---
const MirmirNefesiModal = ({ onClose, onComplete }) => {
    const [phase, setPhase] = useState('intro');
    const [counter, setCounter] = useState(4);
    const [cycle, setCycle] = useState(0);
    const totalCycles = 7;

    useEffect(() => {
        let interval;
        if (phase === 'inhale' || phase === 'hold' || phase === 'exhale') {
            interval = setInterval(() => {
                setCounter((prev) => {
                    if (prev === 1) {
                        if (phase === 'inhale') { setPhase('hold'); return 4; }
                        else if (phase === 'hold') { setPhase('exhale'); return 4; }
                        else if (phase === 'exhale') {
                            if (cycle + 1 >= totalCycles) { setPhase('finish'); return 0; }
                            setCycle(c => c + 1); setPhase('inhale'); return 4;
                        }
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [phase, cycle]);

    const startBreathing = () => { setPhase('inhale'); setCounter(4); setCycle(0); };

    const getPhaseText = () => {
        switch (phase) {
            case 'inhale': return { title: "NEFES AL (4sn)", desc: "Karnını şişirerek burnundan derin nefes al.", color: "#0d9488" };
            case 'hold': return { title: "TUT (4sn)", desc: "Nefesini nazikçe tut. Kontrol sende.", color: "#f59e0b" };
            case 'exhale': return { title: "MIRMIRLA VER (4sn)", desc: "Dudaklar kapalı, 'Mmm' sesi çıkararak titreşim yarat.", color: "#f97316" };
            default: return { title: "", desc: "", color: "#fff" };
        }
    };
    const currentInfo = getPhaseText();

    return (
        <Modal visible={true} animationType="fade">
            <SafeAreaView style={{ flex: 1, backgroundColor: '#fffbeb' }}>
                <TouchableOpacity onPress={onClose} style={{ position: 'absolute', top: 50, right: 20, zIndex: 10, padding: 10, backgroundColor: 'rgba(0,0,0,0.05)', borderRadius: 20 }}>
                    <X size={24} color="#4b5563" />
                </TouchableOpacity>
                {phase === 'intro' && (
                    <View style={{ flex: 1, padding: 30, justifyContent: 'center', alignItems: 'center' }}>
                        <View style={{ width: 100, height: 100, backgroundColor: '#ccfbf1', borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
                            <Wind size={48} color="#0f766e" />
                        </View>
                        <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#115e59', marginBottom: 12 }}>Mırmır Nefesi</Text>
                        <Text style={{ fontSize: 16, color: '#4b5563', textAlign: 'center', lineHeight: 24, marginBottom: 30 }}>Sinir sistemini sakinleştiren 4-4-4 tekniği.</Text>
                        <TouchableOpacity onPress={startBreathing} style={{ backgroundColor: '#0d9488', paddingHorizontal: 40, paddingVertical: 16, borderRadius: 30 }}>
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 18 }}>Başla</Text>
                        </TouchableOpacity>
                    </View>
                )}
                {(phase === 'inhale' || phase === 'hold' || phase === 'exhale') && (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                        <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#9ca3af', marginBottom: 40 }}>Döngü {cycle + 1} / {totalCycles}</Text>
                        <View style={{ width: 250, height: 250, borderRadius: 125, backgroundColor: currentInfo.color, alignItems: 'center', justifyContent: 'center', shadowColor: currentInfo.color, shadowOpacity: 0.5, shadowRadius: 20, elevation: 10, transform: [{ scale: phase === 'inhale' ? 1.1 : phase === 'exhale' ? 0.9 : 1 }] }}>
                            <Text style={{ fontSize: 80, fontWeight: 'bold', color: 'white' }}>{counter}</Text>
                            <Text style={{ fontSize: 16, color: 'rgba(255,255,255,0.9)', fontWeight: 'bold', marginTop: 10 }}>{currentInfo.title}</Text>
                        </View>
                        <Text style={{ fontSize: 20, textAlign: 'center', color: '#374151', marginTop: 50, fontWeight: '500', paddingHorizontal: 20 }}>{currentInfo.desc}</Text>
                    </View>
                )}
                {phase === 'finish' && (
                    <View style={{ flex: 1, padding: 30, justifyContent: 'center', alignItems: 'center' }}>
                        <Sparkles size={64} color="#f59e0b" style={{ marginBottom: 20 }} />
                        <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#1f2937', marginBottom: 10 }}>Harika Hissettin!</Text>
                        <TouchableOpacity onPress={() => { onComplete(); onClose(); }} style={{ backgroundColor: '#111827', paddingHorizontal: 40, paddingVertical: 16, borderRadius: 30 }}>
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 18 }}>Tamamla (+10 XP)</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </SafeAreaView>
        </Modal>
    );
};

// 5. AKTİVİTE MODALI (TESTLER) - GÖRSELDEKİ TASARIM
const AktiviteModal = ({ type, id, baslik, kapat, onTamamla, onRecommend }) => {
    if (type === 'mbti_test') {
        return <MBTITestModal onClose={kapat} onComplete={onTamamla} />;
    }
    return <ClinicalTestModal type={id} onClose={kapat} onComplete={onTamamla} onRecommend={onRecommend} />;
};

// --- GÖRSELE GÖRE YENİLENMİŞ KLİNİK TEST MODALI (BECK VS.) ---
const ClinicalTestModal = ({ type, onClose, onComplete, onRecommend }) => {
    const [step, setStep] = useState('intro');
    const [qIndex, setQIndex] = useState(0);
    const [totalScore, setTotalScore] = useState(0);

    const isAnxiety = type === 'beck_anxiety';
    const title = isAnxiety ? "Beck Anksiyete" : "Beck Depresyon";
    const desc = isAnxiety ? "Son 1 haftada (bugün dahil) yaşadığın kaygı belirtilerini ölçer." : "Son 1 haftada (bugün dahil) hissettiğin duygu durumunu analiz eder.";
    const questions = isAnxiety ? BAI_QUESTIONS : BDI_QUESTIONS;

    // Görseldeki renk paleti (0: Yeşil, 1: Sarı/Krem, 2: Turuncu, 3: Kırmızı/Pembe)
    const optionColors = [
        { bg: '#dcfce7', text: '#166534' }, // Hiç
        { bg: '#fef9c3', text: '#854d0e' }, // Hafif
        { bg: '#ffedd5', text: '#9a3412' }, // Orta
        { bg: '#fee2e2', text: '#991b1b' }  // Şiddetli
    ];

    const handleAnswer = (val) => {
        setTotalScore(prev => prev + val);
        if (qIndex < questions.length - 1) {
            setQIndex(qIndex + 1);
        } else {
            setStep('result');
        }
    };

    const getResult = () => {
        const score = totalScore;
        let level = "Normal";
        let color = "#16a34a";
        let rec = null;

        if (isAnxiety) {
            if (score >= 15) { level = "Şiddetli Kaygı"; color = "#e11d48"; rec = 'anksiyete_yonetimi'; }
            else if (score >= 10) { level = "Orta Düzey Kaygı"; color = "#f97316"; rec = 'anksiyete_yonetimi'; }
            else if (score >= 5) { level = "Hafif Kaygı"; color = "#eab308"; }
        } else {
            if (score >= 15) { level = "Şiddetli Depresif Belirtiler"; color = "#e11d48"; rec = 'ozguvenini_yukseltme'; }
            else if (score >= 10) { level = "Orta Düzey"; color = "#f97316"; rec = 'ozguvenini_yukseltme'; }
            else if (score >= 5) { level = "Hafif Düzey"; color = "#eab308"; }
        }
        return { level, color, rec };
    };

    const resultData = step === 'result' ? getResult() : null;

    return (
        <Modal visible={true} animationType="slide" transparent={false}>
            {/* Arka plan: Görseldeki krem rengi */}
            <SafeAreaView style={{ flex: 1, backgroundColor: '#fffbeb' }}>

                {/* --- HEADER --- */}
                <View style={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                        <TouchableOpacity onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.05, elevation: 2 }}>
                            <ArrowLeft size={24} color="#374151" />
                        </TouchableOpacity>
                        <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>{title}</Text>
                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#f97316' }}>
                            {step === 'test' ? `${qIndex + 1}/${questions.length}` : ''}
                        </Text>
                    </View>
                    {/* İlerleme Çubuğu */}
                    {step === 'test' && (
                        <View style={{ height: 4, backgroundColor: '#e5e7eb', borderRadius: 2, width: '100%' }}>
                            <View style={{ height: '100%', width: `${((qIndex + 1) / questions.length) * 100}%`, backgroundColor: '#f97316', borderRadius: 2 }} />
                        </View>
                    )}
                </View>

                {step === 'intro' && (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
                        <View style={{ width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 24, backgroundColor: isAnxiety ? '#ffe4e6' : '#dbeafe' }}>
                            {isAnxiety ? <Activity size={48} color="#e11d48" /> : <Cloud size={48} color="#2563eb" />}
                        </View>
                        <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#1f2937', marginBottom: 16, textAlign: 'center' }}>{title}</Text>
                        <Text style={{ fontSize: 16, color: '#4b5563', textAlign: 'center', marginBottom: 30, lineHeight: 24 }}>{desc}</Text>

                        <TouchableOpacity onPress={() => setStep('test')} style={{ width: '100%', paddingVertical: 18, backgroundColor: isAnxiety ? '#f43f5e' : '#3b82f6', borderRadius: 20, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 5 }}>
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 18 }}>Teste Başla</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {step === 'test' && (
                    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24 }}>
                        {/* Soru Açıklaması */}
                        <Text style={{ textAlign: 'center', color: '#6b7280', marginBottom: 24, fontSize: 14 }}>
                            {isAnxiety
                                ? "Son bir hafta içinde aşağıdaki belirtilerden ne kadar rahatsız oldunuz?"
                                : "Aşağıdaki ifadelerden size en uygun olanı seçin."}
                        </Text>

                        {/* Soru Kartı (Görseldeki Beyaz Kart) */}
                        <View style={{ backgroundColor: 'white', borderRadius: 24, padding: 24, marginBottom: 32, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, elevation: 3, minHeight: 120, alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#1f2937', textAlign: 'center', lineHeight: 28 }}>
                                {isAnxiety ? questions[qIndex] : questions[qIndex].cat}
                            </Text>
                        </View>

                        {/* Şıklar (Renkli Butonlar) */}
                        <View style={{ gap: 12 }}>
                            {isAnxiety ? (
                                // Anksiyete (0-3 Puanlık Sabit Şıklar)
                                ["Hiç", "Hafif", "Orta", "Şiddetli"].map((label, val) => (
                                    <TouchableOpacity
                                        key={val}
                                        onPress={() => handleAnswer(val)}
                                        style={{
                                            backgroundColor: optionColors[val].bg,
                                            paddingVertical: 18,
                                            paddingHorizontal: 24,
                                            borderRadius: 16,
                                            flexDirection: 'row',
                                            justifyContent: 'space-between',
                                            alignItems: 'center'
                                        }}
                                    >
                                        <Text style={{ fontWeight: 'bold', color: '#374151', fontSize: 16 }}>{label}</Text>
                                        <Text style={{ fontWeight: 'bold', color: '#6b7280', fontSize: 16 }}>{val}</Text>
                                    </TouchableOpacity>
                                ))
                            ) : (
                                // Depresyon (Değişken Şıklar)
                                questions[qIndex].opts.map((opt, idx) => {
                                    const colorIdx = idx > 3 ? 3 : idx; // 4 şık varsa renklendir
                                    return (
                                        <TouchableOpacity
                                            key={opt.val}
                                            onPress={() => handleAnswer(opt.val)}
                                            style={{
                                                backgroundColor: optionColors[colorIdx].bg,
                                                paddingVertical: 18,
                                                paddingHorizontal: 20,
                                                borderRadius: 16,
                                                marginBottom: 8
                                            }}
                                        >
                                            <Text style={{ fontSize: 15, fontWeight: '600', color: '#374151', lineHeight: 22 }}>{opt.text}</Text>
                                        </TouchableOpacity>
                                    );
                                })
                            )}
                        </View>
                    </ScrollView>
                )}

                {step === 'result' && (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
                        <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#9ca3af', letterSpacing: 1, marginBottom: 8 }}>SONUÇ</Text>
                        <Text style={{ fontSize: 36, fontWeight: 'bold', marginBottom: 16, color: resultData.color }}>{resultData.level}</Text>
                        <Text style={{ color: '#6b7280', textAlign: 'center', marginBottom: 32 }}>Bu puan son bir haftadaki hislerini yansıtıyor. Bir uzmana danışmak her zaman en iyisidir.</Text>

                        {resultData.rec && (
                            <TouchableOpacity style={styles.recCard} onPress={() => onRecommend(resultData.rec)}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                    <View style={{ padding: 8, backgroundColor: '#ffedd5', borderRadius: 20, marginRight: 8 }}>
                                        <Star size={16} color="#ea580c" />
                                    </View>
                                    <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#ea580c' }}>SANA ÖZEL ÖNERİ</Text>
                                </View>
                                <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937', marginBottom: 4 }}>Modi Yolculuğu Başlat</Text>
                                <Text style={{ fontSize: 14, color: '#6b7280' }}>Bu durumla başa çıkman için hazırladığım programa göz at.</Text>
                            </TouchableOpacity>
                        )}

                        <TouchableOpacity onPress={() => { onComplete(); onClose(); }} style={{ paddingHorizontal: 32, paddingVertical: 16, backgroundColor: '#111827', borderRadius: 20, width: '100%', alignItems: 'center' }}>
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Tamamla (+60 XP)</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </SafeAreaView>
        </Modal>
    );
};

// --- GÖRSELE GÖRE YENİLENMİŞ MBTI TEST MODALI ---
const MBTITestModal = ({ onClose, onComplete }) => {
    const [step, setStep] = useState('intro');
    const [qIndex, setQIndex] = useState(0);
    const [scores, setScores] = useState({ E: 0, I: 0, S: 0, N: 0, T: 0, F: 0, J: 0, P: 0 });
    const [result, setResult] = useState(null);

    // MBTI için renk paleti (Görselle uyumlu)
    const mbtiColors = [
        { bg: '#dcfce7', text: 'Kesinlikle Katılıyorum' }, // Yeşil
        { bg: '#fef9c3', text: 'Katılıyorum' },           // Sarı
        { bg: '#ffedd5', text: 'Katılmıyorum' },          // Turuncu
        { bg: '#fee2e2', text: 'Kesinlikle Katılmıyorum' } // Kırmızı
    ];

    const handleAnswer = (val) => {
        const q = MBTI_QUESTIONS[qIndex];
        const type = q.type;
        const impact = 1;
        const newScores = { ...scores };
        if (type === 'EI') { if (val > 0) newScores.I += impact; else newScores.E += impact; }
        if (type === 'SN') { if (val > 0) newScores.S += impact; else newScores.N += impact; }
        if (type === 'TF') { if (val > 0) newScores.T += impact; else newScores.F += impact; }
        if (type === 'JP') { if (val > 0) newScores.J += impact; else newScores.P += impact; }
        setScores(newScores);
        if (qIndex < MBTI_QUESTIONS.length - 1) { setQIndex(qIndex + 1); } else { calculateResult(newScores); }
    };

    const calculateResult = (finalScores) => {
        const code = [
            finalScores.E > finalScores.I ? 'E' : 'I',
            finalScores.N > finalScores.S ? 'N' : 'S',
            finalScores.F > finalScores.T ? 'F' : 'T',
            finalScores.P > finalScores.J ? 'P' : 'J',
        ].join('');
        setResult(code);
        setStep('result');
    };

    return (
        <Modal visible={true} animationType="fade">
            <SafeAreaView style={{ flex: 1, backgroundColor: '#fffbeb' }}>

                {/* --- HEADER --- */}
                <View style={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 10 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                        <TouchableOpacity onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.05, elevation: 2 }}>
                            <ArrowLeft size={24} color="#374151" />
                        </TouchableOpacity>
                        <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>16 Kişilik Testi</Text>
                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#f97316' }}>
                            {step === 'test' ? `${qIndex + 1}/${MBTI_QUESTIONS.length}` : ''}
                        </Text>
                    </View>
                    {step === 'test' && (
                        <View style={{ height: 4, backgroundColor: '#e5e7eb', borderRadius: 2, width: '100%' }}>
                            <View style={{ height: '100%', width: `${((qIndex + 1) / MBTI_QUESTIONS.length) * 100}%`, backgroundColor: '#f97316', borderRadius: 2 }} />
                        </View>
                    )}
                </View>

                {step === 'intro' && (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
                        <View style={{ width: 100, height: 100, backgroundColor: '#e0e7ff', borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
                            <Users size={48} color="#4f46e5" />
                        </View>
                        <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#1f2937', marginBottom: 10, textAlign: 'center' }}>Kendini Keşfet</Text>
                        <Text style={{ color: '#4b5563', textAlign: 'center', marginBottom: 30, fontSize: 16, lineHeight: 24 }}>Dünyayı nasıl algıladığını ve kararlarını nasıl verdiğini öğrenmek için testi tamamla.</Text>
                        <TouchableOpacity onPress={() => setStep('test')} style={{ width: '100%', paddingVertical: 18, backgroundColor: '#4f46e5', borderRadius: 20, alignItems: 'center', shadowColor: '#4f46e5', shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 }}>
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 18 }}>Teste Başla</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {step === 'test' && (
                    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24 }}>
                        <Text style={{ textAlign: 'center', color: '#6b7280', marginBottom: 24, fontSize: 14 }}>
                            Bu ifade seni ne kadar yansıtıyor?
                        </Text>

                        {/* Soru Kartı */}
                        <View style={{ backgroundColor: 'white', borderRadius: 24, padding: 24, marginBottom: 32, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, elevation: 3, minHeight: 120, alignItems: 'center', justifyContent: 'center' }}>
                            <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#1f2937', textAlign: 'center', lineHeight: 28 }}>
                                {MBTI_QUESTIONS[qIndex].text}
                            </Text>
                        </View>

                        {/* Şıklar */}
                        <View style={{ gap: 12 }}>
                            <TouchableOpacity onPress={() => handleAnswer(1)} style={{ backgroundColor: mbtiColors[0].bg, paddingVertical: 18, borderRadius: 16, alignItems: 'center' }}>
                                <Text style={{ fontWeight: 'bold', color: '#166534', fontSize: 16 }}>Kesinlikle Katılıyorum</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleAnswer(0.5)} style={{ backgroundColor: mbtiColors[1].bg, paddingVertical: 18, borderRadius: 16, alignItems: 'center' }}>
                                <Text style={{ fontWeight: 'bold', color: '#854d0e', fontSize: 16 }}>Katılıyorum</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleAnswer(-0.5)} style={{ backgroundColor: mbtiColors[2].bg, paddingVertical: 18, borderRadius: 16, alignItems: 'center' }}>
                                <Text style={{ fontWeight: 'bold', color: '#9a3412', fontSize: 16 }}>Katılmıyorum</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleAnswer(-1)} style={{ backgroundColor: mbtiColors[3].bg, paddingVertical: 18, borderRadius: 16, alignItems: 'center' }}>
                                <Text style={{ fontWeight: 'bold', color: '#991b1b', fontSize: 16 }}>Kesinlikle Katılmıyorum</Text>
                            </TouchableOpacity>
                        </View>
                    </ScrollView>
                )}

                {step === 'result' && (
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 }}>
                        <Sparkles size={80} color="#f59e0b" style={{ marginBottom: 20 }} />
                        <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#9ca3af', marginBottom: 8 }}>SENİN TİPİN</Text>
                        <Text style={{ fontSize: 48, fontWeight: 'bold', color: '#4f46e5', marginBottom: 10 }}>{result}</Text>
                        <Text style={{ fontSize: 18, fontStyle: 'italic', color: '#374151', marginBottom: 40 }}>"Eşsiz bir bakış açısı."</Text>
                        <TouchableOpacity onPress={onClose} style={{ width: '100%', paddingVertical: 16, backgroundColor: '#111827', borderRadius: 20, alignItems: 'center' }}>
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Harika (+50 XP)</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </SafeAreaView>
        </Modal>
    );
};

// 6. ENDİŞE KUTUSU (YENİ TASARIM: BULANIK KAPSÜL & PATİ MÜHRÜ 🐾)
const EndiseKutusu = ({ kapat, onTamamla }) => {
    const [text, setText] = useState('');
    const [isSealed, setIsSealed] = useState(false); // Mühürlendi mi?
    
    // Animasyon Değerleri
    const pawScale = useRef(new Animated.Value(0)).current; // Pati büyüklüğü (0 -> 1)
    const blurOpacity = useRef(new Animated.Value(0)).current; // Bulanıklık katmanı (0 -> 1)

    const handleSeal = () => {
        if (!text.trim()) return;

        setIsSealed(true);

        // Animasyon Sırası:
        Animated.parallel([
            // 1. Pati "BAM" diye ekrana basılsın (Yaylanarak)
            Animated.spring(pawScale, {
                toValue: 1,
                friction: 5,
                tension: 40,
                useNativeDriver: true
            }),
            // 2. Yazı yavaşça silikleşsin/kilitlensin
            Animated.timing(blurOpacity, {
                toValue: 1,
                duration: 800,
                useNativeDriver: true
            })
        ]).start(() => {
            // Animasyon bitince 1.5 saniye bekle ve kapat
            setTimeout(() => {
                onTamamla();
            }, 1500);
        });
    };

    return (
        <Modal visible={true} transparent={true} animationType="fade">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                <View style={{ width: '100%', backgroundColor: '#fff7ed', borderRadius: 24, padding: 24, overflow: 'hidden' }}>
                    
                    {/* Header */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, alignItems: 'center' }}>
                        <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#9a3412' }}>Endişe Kapsülü 💊</Text>
                        {!isSealed && <TouchableOpacity onPress={kapat}><X size={24} color="#9ca3af" /></TouchableOpacity>}
                    </View>

                    {/* Açıklama */}
                    <Text style={{ color: '#4b5563', marginBottom: 16, fontSize: 14 }}>
                        {isSealed 
                            ? "Bu düşünce mühürlendi ve arşive kaldırıldı. Artık zihnini meşgul etmesine izin verme. 🔒" 
                            : "Seni rahatsız eden şeyi buraya yaz. Modi onu mühürleyip senin için saklayacak."}
                    </Text>

                    {/* Yazı Alanı ve Efektler */}
                    <View style={{ marginBottom: 20, justifyContent: 'center', alignItems: 'center' }}>
                        
                        {/* Asıl Yazı Alanı */}
                        <TextInput
                            style={{ 
                                width: '100%', 
                                backgroundColor: 'white', 
                                borderRadius: 16, 
                                padding: 16, 
                                height: 120, 
                                textAlignVertical: 'top', 
                                color: '#374151',
                                borderWidth: 1,
                                borderColor: '#fed7aa',
                                opacity: isSealed ? 0.3 : 1 // Mühürlenince soluklaşsın
                            }}
                            multiline
                            placeholder="Endişeni buraya dök..."
                            placeholderTextColor="#9ca3af"
                            value={text}
                            onChangeText={setText}
                            editable={!isSealed} // Mühürlenince düzenlenemesin
                        />

                        {/* Mühürlenme Sonrası KİLİT Katmanı (Bulanık Efekt) */}
                        <Animated.View 
                            style={{ 
                                position: 'absolute', 
                                top: 0, left: 0, right: 0, bottom: 0, 
                                backgroundColor: 'rgba(255,255,255,0.6)', 
                                borderRadius: 16, 
                                justifyContent: 'center', 
                                alignItems: 'center',
                                opacity: blurOpacity // Animasyonla görünür olacak
                            }}
                            pointerEvents="none"
                        >
                            <Lock size={48} color="#9a3412" />
                        </Animated.View>

                        {/* PATİ MÜHRÜ (Animasyonlu) */}
                        <Animated.View 
                            style={{ 
                                position: 'absolute', 
                                transform: [{ scale: pawScale }, { rotate: '-15deg' }], // Hafif eğik pati
                                shadowColor: "#ea580c", 
                                shadowOffset: { width: 0, height: 4 }, 
                                shadowOpacity: 0.3, 
                                shadowRadius: 5
                            }}
                        >
                            <View style={{ 
                                width: 80, height: 80, borderRadius: 40, 
                                backgroundColor: '#fb923c', 
                                alignItems: 'center', justifyContent: 'center', 
                                borderWidth: 4, borderColor: '#fff7ed' 
                            }}>
                                <PawPrint size={40} color="white" fill="white" />
                            </View>
                        </Animated.View>

                    </View>

                    {/* Buton */}
                    {!isSealed && (
                        <TouchableOpacity
                            onPress={handleSeal}
                            style={{ 
                                backgroundColor: '#ea580c', 
                                padding: 16, 
                                borderRadius: 16, 
                                alignItems: 'center',
                                flexDirection: 'row',
                                justifyContent: 'center',
                                gap: 8,
                                shadowColor: '#ea580c', shadowOpacity: 0.2, elevation: 3
                            }}
                        >
                            <PawPrint size={20} color="white" />
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Modi'ye Emanet Et</Text>
                        </TouchableOpacity>
                    )}
                </View>
            </View>
        </Modal>
    );
};

// --- YENİ ÖZELLİK: DÜŞÜNCE YUMAĞI (CBT - Bilişsel Ayrıştırma) ---
const DusunceYumagiModal = ({ onClose, onComplete }) => {
    const [step, setStep] = useState(0); // 0: Giriş, 1-3: Sorular, 4: Sonuç
    const [thought, setThought] = useState('');
    const [answers, setAnswers] = useState(['', '', '']);
    
    // Animasyon Değerleri
    const scaleAnim = useRef(new Animated.Value(1)).current;
    const rotateAnim = useRef(new Animated.Value(0)).current;
    const opacityAnim = useRef(new Animated.Value(1)).current;

    // Sorular (Bilişsel Davranışçı Terapi Temelli)
    const questions = [
        "Bu düşünceye dair somut bir kanıtın var mı? Yoksa sadece bir varsayım mı?",
        "Bu durumun gerçekleşmesi halinde en kötü ne olabilir? Ve bununla başa çıkabilir misin?",
        "Bu durumu yaşayan çok sevdiğin bir arkadaşın olsaydı, ona ne söylerdin?"
    ];

    const handleNext = () => {
        // Pati Animasyonu
        Animated.sequence([
            Animated.parallel([
                Animated.timing(scaleAnim, { toValue: 0.8, duration: 150, useNativeDriver: true }),
                Animated.timing(rotateAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
            ]),
            Animated.parallel([
                Animated.timing(scaleAnim, { toValue: 1, duration: 300, useNativeDriver: true }),
                Animated.timing(rotateAnim, { toValue: 0, duration: 0, useNativeDriver: true }), // Reset rotate
            ])
        ]).start();

        if (step < 3) {
            setStep(step + 1);
        } else {
            setStep(4); // Bitiş ekranı
            // Yumağın tamamen düzelme animasyonu
            Animated.timing(opacityAnim, { toValue: 0, duration: 500, useNativeDriver: true }).start();
        }
    };

    // Dönme animasyonu interpolasyonu
    const spin = rotateAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg']
    });

    return (
        <Modal visible={true} animationType="fade" transparent={true}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                <View style={{ width: '100%', backgroundColor: '#fff7ed', borderRadius: 30, padding: 24, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.2, elevation: 10 }}>
                    
                    {/* Header */}
                    <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                        <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#9a3412' }}>Düşünce Yumağı 🧶</Text>
                        <TouchableOpacity onPress={onClose}><X size={24} color="#9ca3af" /></TouchableOpacity>
                    </View>

                    {/* GÖRSEL ALAN (YUMAK) */}
                    <View style={{ height: 120, justifyContent: 'center', alignItems: 'center', marginBottom: 20 }}>
                        {step < 4 ? (
                            <Animated.View style={{ transform: [{ scale: scaleAnim }, { rotate: spin }] }}>
                                {/* KARMAŞIK YUMAK (SVG SİMÜLASYONU) */}
                                <Svg height="100" width="100" viewBox="0 0 100 100">
                                    <Circle cx="50" cy="50" r="40" fill={step === 0 ? "#4b5563" : step === 1 ? "#6b7280" : step === 2 ? "#f97316" : "#fb923c"} />
                                    <Path d="M20,50 Q30,20 50,50 T80,50" stroke="white" strokeWidth="2" fill="none" opacity="0.5" />
                                    <Path d="M30,30 Q50,70 70,30" stroke="white" strokeWidth="2" fill="none" opacity="0.5" />
                                    {/* Dikenler/Karmaşa (Adım ilerledikçe azalır) */}
                                    {step < 2 && <Path d="M10,10 L90,90 M10,90 L90,10" stroke="#374151" strokeWidth="3" opacity="0.3" />}
                                </Svg>
                                {/* MODİ PATİSİ (SADECE GEÇİŞLERDE GÖRÜNEBİLİR, ŞİMDİLİK STATİK EFEKT) */}
                            </Animated.View>
                        ) : (
                            <Animated.View style={{ transform: [{ scale: 1.2 }] }}>
                                {/* DÜZENLİ TOP */}
                                <Svg height="100" width="100" viewBox="0 0 100 100">
                                    <Circle cx="50" cy="50" r="40" fill="#22c55e" />
                                    <Path d="M20,50 Q35,40 50,50 T80,50" stroke="white" strokeWidth="3" fill="none" />
                                    {/* Gülen Yüz */}
                                    <Path d="M35,40 Q50,40 65,40" stroke="white" strokeWidth="3" strokeLinecap="round" />
                                    <Path d="M40,60 Q50,70 60,60" stroke="white" strokeWidth="3" strokeLinecap="round" fill="none"/>
                                </Svg>
                            </Animated.View>
                        )}
                    </View>

                    {/* İÇERİK ALANI */}
                    <ScrollView contentContainerStyle={{ width: '100%', alignItems: 'center' }}>
                        {step === 0 && (
                            <>
                                <Text style={{ textAlign: 'center', color: '#4b5563', marginBottom: 16, fontSize: 16 }}>
                                    Zihnindeki o karmaşık düşünceyi buraya bırak. Modi onu senin için çözecek.
                                </Text>
                                <TextInput
                                    style={{ width: '100%', backgroundColor: 'white', borderRadius: 16, padding: 16, height: 100, textAlignVertical: 'top', borderWidth: 1, borderColor: '#fed7aa', color: '#374151' }}
                                    placeholder="Aklını kurcalayan düşünce nedir?"
                                    placeholderTextColor="#9ca3af"
                                    multiline
                                    value={thought}
                                    onChangeText={setThought}
                                />
                            </>
                        )}

                        {(step >= 1 && step <= 3) && (
                            <>
                                <Text style={{ fontSize: 14, color: '#f97316', fontWeight: 'bold', marginBottom: 8 }}>ADIM {step}/3</Text>
                                <Text style={{ textAlign: 'center', fontSize: 18, fontWeight: 'bold', color: '#1f2937', marginBottom: 16 }}>
                                    {questions[step - 1]}
                                </Text>
                                <TextInput
                                    style={{ width: '100%', backgroundColor: 'white', borderRadius: 16, padding: 16, height: 80, textAlignVertical: 'top', borderWidth: 1, borderColor: '#fed7aa', color: '#374151' }}
                                    placeholder="Cevabın..."
                                    placeholderTextColor="#9ca3af"
                                    multiline
                                    value={answers[step-1]}
                                    onChangeText={(text) => {
                                        const newAnswers = [...answers];
                                        newAnswers[step-1] = text;
                                        setAnswers(newAnswers);
                                    }}
                                />
                            </>
                        )}

                        {step === 4 && (
                            <View style={{ alignItems: 'center' }}>
                                <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#15803d', marginBottom: 8 }}>Yumak Çözüldü!</Text>
                                <Text style={{ textAlign: 'center', color: '#4b5563', marginBottom: 20 }}>
                                    Karmaşık düşünceler, parçalara ayrıldığında o kadar da korkutucu değildir. Modi bu topu oynamak için aldı bile! 🐾
                                </Text>
                            </View>
                        )}
                    </ScrollView>

                    {/* BUTON */}
                    <TouchableOpacity
                        onPress={() => {
                            if (step === 0 && !thought.trim()) return;
                            if (step === 4) { onComplete(); onClose(); return; }
                            handleNext();
                        }}
                        style={{ marginTop: 20, backgroundColor: step === 4 ? '#22c55e' : '#f97316', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 24, width: '100%', alignItems: 'center', shadowColor: step === 4 ? '#22c55e' : '#f97316', shadowOpacity: 0.3, elevation: 4 }}
                    >
                        <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>
                            {step === 0 ? "Modi'ye Ver" : step === 3 ? "Çözümle" : step === 4 ? "Harika (+20 XP)" : "Devam Et"}
                        </Text>
                    </TouchableOpacity>

                </View>
            </View>
        </Modal>
    );
};

// 7. HAFTALIK REFLEKSİYON
const HaftalikRefleksiyon = ({ kapat, tamamla, ozelSorular }) => {
    return (
        <Modal visible={true} animationType="slide">
            <SafeAreaView style={{ flex: 1, backgroundColor: '#f0fdfa', padding: 24 }}>
                <TouchableOpacity onPress={kapat} style={{ alignSelf: 'flex-end' }}><X size={24} color="#333" /></TouchableOpacity>
                <Text style={{ fontSize: 28, fontWeight: 'bold', color: '#0f766e', marginTop: 20, marginBottom: 10 }}>Haftalık Değerlendirme</Text>
                <Text style={{ fontSize: 16, color: '#555', marginBottom: 30 }}>Kendine dürüst olma vakti.</Text>

                {(ozelSorular || ["Bu hafta seni en çok ne mutlu etti?", "Neyi daha iyi yapabilirdin?"]).map((soru, i) => (
                    <View key={i} style={{ marginBottom: 20 }}>
                        <Text style={{ fontWeight: 'bold', color: '#134e4a', marginBottom: 8 }}>{soru}</Text>
                        <TextInput style={{ backgroundColor: 'white', padding: 12, borderRadius: 12, height: 80, textAlignVertical: 'top' }} multiline />
                    </View>
                ))}

                <TouchableOpacity onPress={tamamla} style={{ backgroundColor: '#0d9488', padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 20 }}>
                    <Text style={{ color: 'white', fontWeight: 'bold' }}>Tamamla</Text>
                </TouchableOpacity>
            </SafeAreaView>
        </Modal>
    );
};

// 8. YOLCULUK DETAY
// 8. YOLCULUK DETAY (GÜNCELLENMİŞ: PATİ İZİ TAKİPLİ)
// 8. YOLCULUK DETAY (GÖRSELDEKİ MODERN VE DETAYLI TASARIM)
// 8. YOLCULUK DETAY (GÜNCELLENMİŞ: BAŞLATMA VE 24 SAAT KİLİDİ)
const YolculukDetay = ({ yolculuk, kapat, onGorevAc, tamamlananlar, baslatilmis, onBaslat, tamamlanmaZamanlari }) => {
    // 24 Saat Kontrolü Yardımcı Fonksiyonu
    const getLockStatus = (gunIndex) => {
        if (gunIndex === 0) return { locked: false }; // İlk gün her zaman açık

        const prevDayTasks = yolculuk.gunler[gunIndex - 1].gorevler;
        const prevTask = prevDayTasks[0]; // Basitleştirilmiş: Her gün 1 ana görev var varsayıyoruz
        const isPrevDone = tamamlananlar.includes(prevTask.id);

        if (!isPrevDone) return { locked: true, reason: 'prev_incomplete' }; // Önceki gün bitmedi

        // Zaman Kontrolü
        const completionTime = tamamlanmaZamanlari[prevTask.id];
        if (!completionTime) return { locked: false }; // Eski kayıtlar için açık bırak

        const now = Date.now();
        const diff = now - completionTime;
        const hoursPassed = diff / (1000 * 60 * 60);
        
        if (hoursPassed < 24) {
            const hoursLeft = Math.ceil(24 - hoursPassed);
            return { locked: true, reason: 'time_lock', hoursLeft };
        }

        return { locked: false };
    };

    return (
        <Modal visible={true} animationType="slide">
            <SafeAreaView style={{ flex: 1, backgroundColor: '#dbeafe' }}>
                <TouchableOpacity onPress={kapat} style={{ position: 'absolute', top: 50, left: 24, zIndex: 10, width: 44, height: 44, borderRadius: 22, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 }}>
                    <ArrowLeft size={24} color="#374151" />
                </TouchableOpacity>

                <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
                    {/* ÜST KISIM: İKON VE BAŞLIK (MEVCUT TASARIM) */}
                    <View style={{ alignItems: 'center', marginTop: 80, paddingHorizontal: 24 }}>
                        <View style={{ width: 100, height: 100, borderRadius: 30, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 10, elevation: 5, marginBottom: 24 }}>
                            <yolculuk.ikon size={48} color={yolculuk.color} />
                        </View>
                        <Text style={{ fontSize: 24, fontWeight: '800', color: '#1f2937', textAlign: 'center', marginBottom: 12, lineHeight: 32 }}>{yolculuk.tamBaslik}</Text>
                        
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 30 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Calendar size={16} color="#6b7280" /><Text style={{ fontSize: 14, color: '#6b7280', fontWeight: '500' }}>{yolculuk.sure}</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <View style={{ backgroundColor: '#22c55e', borderRadius: 10, width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}><CheckCircle2 size={12} color="white" /></View>
                                <Text style={{ fontSize: 14, color: '#6b7280', fontWeight: '500' }}>Psikolog Onaylı</Text>
                            </View>
                        </View>

                        <View style={{ alignSelf: 'flex-start', marginBottom: 30 }}>
                            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#374151', marginBottom: 8 }}>Bu Yolculuk Hakkında</Text>
                            <Text style={{ fontSize: 15, color: '#6b7280', lineHeight: 22 }}>{yolculuk.aciklama}</Text>
                        </View>
                    </View>

                    {/* --- DURUM KONTROLÜ: BAŞLATILMADIYSA --- */}
                    {!baslatilmis ? (
                        <View style={{ paddingHorizontal: 24 }}>
                            {/* HAFTALIK SORULAR (BAŞLATMADAN ÖNCE) */}
                            {yolculuk.haftalikSorular && (
                                <View style={{ marginBottom: 30 }}>
                                    <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#374151', marginBottom: 16 }}>Kendine Sor 💭</Text>
                                    <View style={{ gap: 12 }}>
                                        {yolculuk.haftalikSorular.map((soru, index) => (
                                            <View key={index} style={{ backgroundColor: 'white', borderRadius: 20, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                                                <View style={{ marginTop: 2, width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: '#f97316', alignItems: 'center', justifyContent: 'center' }}>
                                                    <Text style={{ fontSize: 12, fontWeight: 'bold', color: '#f97316' }}>?</Text>
                                                </View>
                                                <Text style={{ fontSize: 15, color: '#4b5563', lineHeight: 22, flex: 1 }}>{soru}</Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            )}
                            {/* BAŞLAT BUTONU */}
                            <TouchableOpacity onPress={onBaslat} style={{ backgroundColor: '#f97316', borderRadius: 30, paddingVertical: 18, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, shadowColor: "#f97316", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 }}>
                                <Text style={{ fontSize: 18, fontWeight: 'bold', color: 'white' }}>Yolculuğa Başla</Text>
                                <ArrowLeft size={20} color="white" style={{ transform: [{ rotate: '180deg' }] }} />
                            </TouchableOpacity>
                            <Text style={{ textAlign: 'center', fontSize: 11, color: '#9ca3af', marginTop: 12 }}>Bu program profesyonel yardımın yerine geçmez</Text>
                        </View>
                    ) : (
                        /* --- DURUM KONTROLÜ: BAŞLATILDIYSA (GÜNLÜK PROGRAM) --- */
                        <View style={{ paddingHorizontal: 24, marginBottom: 30 }}>
                            <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#374151', marginBottom: 16 }}>Günlük Program 📅</Text>
                            {yolculuk.gunler.map((gun, i) => {
                                const ilkGorev = gun.gorevler[0];
                                const isDone = tamamlananlar.includes(ilkGorev.id);
                                const lockStatus = getLockStatus(i);
                                const isLocked = lockStatus.locked;

                                return (
                                    <TouchableOpacity 
                                        key={i} 
                                        onPress={() => {
                                            if (isLocked) {
                                                if (lockStatus.reason === 'time_lock') {
                                                    Alert.alert("Acele Etme ⏳", `Bir sonraki adım için zihninin dinlenmesi gerek. ${lockStatus.hoursLeft} saat sonra açılacak.`);
                                                } else {
                                                    Alert.alert("Adım Adım 👣", "Önceki günün görevini tamamlamalısın.");
                                                }
                                            } else {
                                                onGorevAc(ilkGorev, isDone);
                                            }
                                        }}
                                        activeOpacity={isLocked ? 1 : 0.7}
                                        style={{ backgroundColor: 'white', borderRadius: 20, padding: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center', shadowColor: "#000", shadowOpacity: 0.03, shadowRadius: 5, elevation: 2, opacity: isLocked ? 0.5 : 1 }}
                                    >
                                        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: isLocked ? '#e5e7eb' : '#fff7ed', alignItems: 'center', justifyContent: 'center', marginRight: 16 }}>
                                            {isLocked ? <Lock size={20} color="#9ca3af" /> : <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#f97316' }}>{gun.gun}</Text>}
                                        </View>
                                        <View style={{ flex: 1 }}>
                                            <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#1f2937', marginBottom: 2 }}>{gun.tema}</Text>
                                            <Text style={{ fontSize: 13, color: '#6b7280' }}>
                                                {isLocked && lockStatus.reason === 'time_lock' 
                                                    ? `${lockStatus.hoursLeft} saat sonra açılacak` 
                                                    : gun.aciklama}
                                            </Text>
                                        </View>
                                        {isDone && <CheckCircle2 size={24} color="#22c55e" />}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}
                </ScrollView>
            </SafeAreaView>
        </Modal>
    );
};

// --- GERÇEK ÇALIŞAN SOUND PANEL (MODİ FM) ---
// --- GÜNCELLENMİŞ, HASSAS SES KONTROLLÜ SOUND PANEL ---
const SoundPanel = ({ onClose }) => {
    const [sounds, setSounds] = useState({});
    const [loading, setLoading] = useState(true);

    // Her sesin seviyesini ayrı ayrı tutan state (Başlangıç: 0.5)
    const [volumes, setVolumes] = useState({
        birds: 0.5,
        rain: 0.5,
        fire: 0.5,
        ocean: 0.5,
        thunder: 0.5
    });

    // Sesleri Yükle ve Çal
    useEffect(() => {
        const loadSounds = async () => {
            try {
                // Arka planda çalma modu
                await Audio.setAudioModeAsync({
                    playsInSilentModeIOS: true,
                    staysActiveInBackground: true,
                    shouldDuckAndroid: true,
                });

                const loadedSounds = {};

                const promises = SOUNDSCAPES.map(async (sound) => {
                    // Ses dosyasını yükle
                    const { sound: soundObj } = await Audio.Sound.createAsync(
                        sound.source,
                        // Başlangıçta 0.5 seviyesinde ve döngüde çal
                        { shouldPlay: true, isLooping: true, volume: 0.5 }
                    );
                    loadedSounds[sound.id] = soundObj;
                });

                await Promise.all(promises);
                setSounds(loadedSounds);
                setLoading(false);
            } catch (error) {
                console.log("Ses yükleme hatası:", error);
                setLoading(false);
            }
        };

        loadSounds();

        // Panel kapanınca sesleri durdur ve temizle
        return () => {
            Object.values(sounds).forEach(async (sound) => {
                await sound.unloadAsync();
            });
        };
    }, []);

    // Ses Seviyesi Değişince Çalışan Fonksiyon
    const handleVolumeChange = async (soundId, volume) => {
        // 1. Önce görsel slider'ı güncelle
        setVolumes(prev => ({ ...prev, [soundId]: volume }));

        // 2. Sonra gerçek sesi ayarla
        if (sounds[soundId]) {
            // Eğer volume 0 ise ses tamamen kesilir
            await sounds[soundId].setVolumeAsync(volume);
        }
    };

    return (
        <Modal transparent visible={true} animationType="slide">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)', justifyContent: 'flex-end' }}>
                <TouchableOpacity style={{ flex: 1 }} onPress={onClose} />
                <View style={{ backgroundColor: 'white', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 40, elevation: 20 }}>

                    {/* Başlık ve Kapatma Butonu */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <View style={{ padding: 8, backgroundColor: '#fff7ed', borderRadius: 12 }}>
                                <Music2 size={24} color="#f97316" />
                            </View>
                            <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#1f2937' }}>Modi FM</Text>
                        </View>
                        <TouchableOpacity onPress={onClose} style={{ padding: 5 }}>
                            <X size={24} color="#9ca3af" />
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={{ padding: 20, alignItems: 'center' }}><Text>Frekanslar ayarlanıyor...</Text></View>
                    ) : (
                        <ScrollView showsVerticalScrollIndicator={false}>
                            {SOUNDSCAPES.map(s => (
                                <View key={s.id} style={{ marginBottom: 20 }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                        <s.icon size={18} color={s.color} style={{ marginRight: 8 }} />
                                        <Text style={{ fontWeight: 'bold', color: '#4b5563' }}>{s.label}</Text>
                                    </View>

                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                        {/* SES AYAR ÇUBUĞU */}
                                        <Slider
                                            style={{ flex: 1, height: 40 }}
                                            minimumValue={0}
                                            maximumValue={1}
                                            step={0.01} // Hassas ayar için adım aralığı
                                            minimumTrackTintColor="#f97316" // Turuncu Dolu Kısım
                                            maximumTrackTintColor="#e5e7eb" // Gri Boş Kısım
                                            thumbTintColor="#f97316"        // Turuncu Yuvarlak Başlık
                                            value={volumes[s.id]}           // State'ten gelen anlık değer
                                            onValueChange={(val) => handleVolumeChange(s.id, val)}
                                        />
                                    </View>
                                </View>
                            ))}
                        </ScrollView>
                    )}

                    <Text style={{ textAlign: 'center', color: '#9ca3af', fontSize: 10, marginTop: 10 }}>
                        İstediğin sesleri birleştirip kendi atmosferini yarat. 🎧
                    </Text>
                </View>
            </View>
        </Modal>
    );
};



// --- EKSİK OLAN BİLEŞENLER (MODIAPP ÜSTÜNE EKLE) ---

// 1. MODİ SOHBET EKRANI
// 1. MODİ SOHBET EKRANI (GÜNCELLENMİŞ: GÜVENLİK VE KRİZ PROTOKOLÜ EKLENDİ 🚨)
// 1. MODİ SOHBET EKRANI (LİMİTLİ + REKLAMLA HAK KAZANMA 💬)
const ModiSohbet = ({ kapat, currentMood, onXPGain, userChatCount, onWatchAd }) => {
    // --- GÜNLÜK LİMİT KONTROLÜ ---
    const checkLimit = () => {
        if (userChatCount >= 3) { // Günde 3 mesaj hakkı
            Alert.alert(
                "Sohbet Hakkın Doldu ⏳",
                "Modi biraz yoruldu. Enerjisini toplamak için kısa bir reklam izleyip +5 mesaj hakkı kazanmak ister misin?",
                [
                    { text: "Kapat", style: "cancel" },
                    { text: "İzle (+5 Hak)", onPress: onWatchAd } // Ana App'teki reklamı tetikler
                ]
            );
            return false;
        }
        return true;
    };

    const getInitialMessage = () => {
        if (['uzgun', 'yalniz', 'kaygili', 'bunalmis'].includes(currentMood.id)) return `Mırrr... İçinden geçenler ağır gibi. Seni yargılamadan dinliyorum. 🐾`;
        return `Selam! Bugün ${currentMood.etiket} gibisin. Neler yapıyorsun? 🐾`;
    };

    const [messages, setMessages] = useState([{ id: 1, text: getInitialMessage(), sender: 'modi' }]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const flatListRef = useRef(null);

    const handleSend = async () => {
        if (!input.trim()) return;
        
        // Limiti kontrol et
        if (!checkLimit()) return;

        const userMsg = { id: Date.now(), text: input, sender: 'user' };
        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setLoading(true);

        // ... (Gemini API Çağrısı ve Kriz Protokolü aynı kalıyor) ...
        try {
            const systemInstruction = `KİMLİK: Sen Modi, sanal kedi terapist. GÖREV: Yargısız, şefkatli destek. KRİZ PROTOKOLÜ: İntihar/zarar verme varsa "Ben uzman değilim, lütfen profesyonel destek al" de.`;
            const replyText = await callGemini(`Kullanıcı dedi ki: "${input}". Şefkatle cevap ver.`, systemInstruction);
            
            setLoading(false);
            setMessages(prev => [...prev, { id: Date.now() + 1, text: replyText, sender: 'modi' }]);
            onXPGain(5); // Hem XP veriyor hem de App.js'de sayaç düşüyor (onXPGain içine sayaç mantığını da ekleyeceğiz)
        } catch (error) {
            setLoading(false);
            setMessages(prev => [...prev, { id: Date.now() + 1, text: "Mırr... Bağlantım koptu.", sender: 'modi' }]);
        }
    };

    return (
        <Modal visible={true} animationType="slide">
            <SafeAreaView style={{ flex: 1, backgroundColor: '#fff7ed' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderColor: '#fed7aa', backgroundColor: 'white' }}>
                    <TouchableOpacity onPress={kapat}><ArrowLeft size={24} color="#f97316" /></TouchableOpacity>
                    <View style={{ flex: 1, alignItems: 'center' }}>
                        <Text style={{ fontWeight: 'bold', fontSize: 18, color: '#f97316' }}>Modi ile Dertleş</Text>
                        <Text style={{ fontSize: 12, color: '#fb923c' }}>Kalan Hakkın: {3 - userChatCount > 0 ? 3 - userChatCount : 0}</Text>
                    </View>
                    <View style={{ width: 40 }} />
                </View>
                {/* ... (Mesaj Listesi UI aynı) ... */}
                <ScrollView ref={flatListRef} contentContainerStyle={{ padding: 20, paddingBottom: 40 }} onContentSizeChange={() => flatListRef.current.scrollToEnd({ animated: true })}>
                    {messages.map(msg => (
                        <View key={msg.id} style={{ alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start', backgroundColor: msg.sender === 'user' ? '#f97316' : 'white', padding: 16, borderRadius: 20, marginBottom: 10, maxWidth: '85%' }}>
                            <Text style={{ color: msg.sender === 'user' ? 'white' : '#374151' }}>{msg.text}</Text>
                        </View>
                    ))}
                    {loading && <Text style={{ marginLeft: 20, color: '#9ca3af' }}>Modi yazıyor...</Text>}
                </ScrollView>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
                    <View style={{ flexDirection: 'row', padding: 16, backgroundColor: 'white', alignItems: 'center', gap: 10 }}>
                        <TextInput value={input} onChangeText={setInput} style={{ flex: 1, backgroundColor: '#f3f4f6', padding: 14, borderRadius: 24 }} placeholder="Yaz..." />
                        <TouchableOpacity onPress={handleSend} style={{ backgroundColor: '#f97316', padding: 12, borderRadius: 24 }}><Send size={20} color="white" /></TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </Modal>
    );
};
// --- YENİ EKLENEN: AVATAR SEÇİM MODALI ---
const AvatarSecimModal = ({ visible, onClose, onSelect, currentAvatarId }) => {
    return (
        <Modal visible={visible} animationType="slide" transparent={true}>
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
                <View style={{ backgroundColor: '#fff7ed', borderTopLeftRadius: 24, borderTopRightRadius: 24, height: '70%', padding: 24 }}>
                    
                    {/* Başlık ve Kapat */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                        <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#9a3412' }}>Avatarını Seç 🎭</Text>
                        <TouchableOpacity onPress={onClose} style={{ padding: 8, backgroundColor: '#fed7aa', borderRadius: 20 }}>
                            <X size={24} color="#9a3412" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView showsVerticalScrollIndicator={false}>
                        {/* Kategorilere Göre Avatarlar */}
                        {Object.entries(AVATARLAR).map(([kategori, liste]) => (
                            <View key={kategori} style={{ marginBottom: 24 }}>
                                <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#c2410c', marginBottom: 12, textTransform: 'capitalize' }}>
                                    {kategori === 'soft_neutral' ? 'Sakin & Nötr' : kategori === 'warm_positive' ? 'Sıcak & Enerjik' : 'Sevimli Dostlar'}
                                </Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
                                    {liste.map((avatar) => {
                                        const isSelected = currentAvatarId === avatar.id;
                                        return (
                                            <TouchableOpacity 
                                                key={avatar.id} 
                                                onPress={() => onSelect(avatar.id)}
                                                style={{ 
                                                    width: '30%', aspectRatio: 1, 
                                                    backgroundColor: avatar.color, 
                                                    borderRadius: 24, 
                                                    alignItems: 'center', justifyContent: 'center',
                                                    borderWidth: isSelected ? 3 : 0,
                                                    borderColor: '#f97316',
                                                    shadowColor: "#000", shadowOpacity: 0.1, elevation: 2
                                                }}
                                            >
                                                <avatar.icon size={32} color={avatar.iconColor} />
                                                {isSelected && (
                                                    <View style={{ position: 'absolute', top: 4, right: 4, backgroundColor: '#f97316', borderRadius: 10, padding: 2 }}>
                                                        <CheckCircle2 size={12} color="white" />
                                                    </View>
                                                )}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>
                        ))}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
};

// 2. KULLANICI PROFİL MODALI (GÜNCELLENDİ: AVATAR DEĞİŞTİRME EKLENDİ 🖼️)
const UserProfile = ({ user, kapat, onLogout, onTestNotification, onUpdateUser }) => {
    const [avatarModalVisible, setAvatarModalVisible] = useState(false);
    
    // Aktif avatarı bul (Yoksa varsayılan User ikonu döner)
    const activeAvatar = Object.values(AVATARLAR).flat().find(a => a.id === user.avatarId);

    const handleAvatarSelect = (newAvatarId) => {
        // 1. Yeni kullanıcı objesini oluştur
        const updatedUser = { ...user, avatarId: newAvatarId };
        // 2. App.js'e haber ver (State ve DB güncellensin)
        onUpdateUser(updatedUser);
        // 3. Modalı kapat
        setAvatarModalVisible(false);
    };

    return (
        <Modal visible={true} animationType="slide" presentationStyle="pageSheet">
            <View style={{ flex: 1, backgroundColor: '#f9fafb', padding: 24 }}>
                
                {/* Header */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 }}>
                    <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#111827' }}>Profil</Text>
                    <TouchableOpacity onPress={kapat} style={{ padding: 8, backgroundColor: '#e5e7eb', borderRadius: 20 }}>
                        <X size={20} color="#374151" />
                    </TouchableOpacity>
                </View>

                {/* Profil Fotoğrafı ve İsim */}
                <View style={{ alignItems: 'center', marginBottom: 30 }}>
                    <TouchableOpacity 
                        onPress={() => setAvatarModalVisible(true)}
                        style={{ position: 'relative' }}
                    >
                        <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: activeAvatar?.color || '#eee', alignItems: 'center', justifyContent: 'center', marginBottom: 16, borderWidth: 2, borderColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, elevation: 5 }}>
                            {activeAvatar ? <activeAvatar.icon size={48} color={activeAvatar.iconColor} /> : <User size={48} color="#9ca3af" />}
                        </View>
                        {/* Düzenle İkonu (Kalem) */}
                        <View style={{ position: 'absolute', bottom: 16, right: 0, backgroundColor: '#f97316', padding: 6, borderRadius: 15, borderWidth: 2, borderColor: 'white' }}>
                            <Palette size={14} color="white" />
                        </View>
                    </TouchableOpacity>

                    <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#1f2937' }}>{user.name}</Text>
                    <Text style={{ fontSize: 14, color: '#6b7280', marginTop: 4 }}>
                        Bağ Seviyesi: {user.level} 💖 • {user.xp} XP
                    </Text>
                    {user.level < 4 ?
                        <Text style={{ fontSize: 10, color: '#9ca3af', marginTop: 2 }}>Henüz tanışma aşamasındasınız.</Text> :
                        <Text style={{ fontSize: 10, color: '#4f46e5', marginTop: 2, fontWeight: 'bold' }}>Güven bağı kuruldu! 🐾</Text>
                    }
                </View>

                {/* İstatistik Kartları */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 30 }}>
                    <View style={styles.statCard}>
                        <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#f97316' }}>{user.stats.fish}</Text>
                        <Text style={{ fontSize: 12, color: '#6b7280' }}>Balık</Text>
                    </View>
                    <View style={{ flexDirection: 'column', backgroundColor: 'white', padding: 16, borderRadius: 16, width: '48%', alignItems: 'center', elevation: 2 }}>
                        <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#6366f1' }}>{Object.keys(user.moodHistory || {}).length}</Text>
                        <Text style={{ fontSize: 12, color: '#6b7280' }}>Günlük Kayıt</Text>
                    </View>
                </View>

                <Text style={{ fontWeight: 'bold', marginBottom: 12, color: '#374151' }}>Ayarlar</Text>
                <TouchableOpacity onPress={onTestNotification} style={{ flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: 'white', borderRadius: 12, marginBottom: 12 }}>
                    <Bell size={20} color="#4b5563" style={{ marginRight: 12 }} />
                    <Text style={{ fontWeight: 'bold', color: '#374151' }}>Bildirim Testi Gönder</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={onLogout} style={{ flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: '#fee2e2', borderRadius: 12 }}>
                    <LogOut size={20} color="#ef4444" style={{ marginRight: 12 }} />
                    <Text style={{ fontWeight: 'bold', color: '#ef4444' }}>Çıkış Yap</Text>
                </TouchableOpacity>

                {/* Avatar Seçim Modalı */}
                <AvatarSecimModal 
                    visible={avatarModalVisible} 
                    onClose={() => setAvatarModalVisible(false)} 
                    currentAvatarId={user.avatarId}
                    onSelect={handleAvatarSelect}
                />
            </View>
        </Modal>
    );
};

// 3. HOŞGELDİN EKRANI (WELCOME)
const ModiWelcomeScreen = ({ onClose }) => {
    const fadeAnim = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        const timer = setTimeout(() => {
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 500,
                useNativeDriver: true
            }).start(() => onClose());
        }, 2000);
        return () => clearTimeout(timer);
    }, []);

    return (
        <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFF8E7', alignItems: 'center', justifyContent: 'center', zIndex: 999, opacity: fadeAnim }}>
            <Cat size={80} color="#f97316" />
            <Text style={{ fontSize: 32, fontWeight: 'bold', color: '#f97316', marginTop: 20 }}>Modi</Text>
            <Text style={{ color: '#9ca3af', marginTop: 10 }}>Senin için buradayım.</Text>
        </Animated.View>
    );
};

// İZİN ALMA FONKSİYONU (LOCAL NOTIFICATIONS İÇİN)
async function registerForPushNotificationsAsync() {
    try {
        // SADECE İZİN İSTE (Push token ALMA)
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            console.log('Bildirim izni reddedildi');
            return false;
        }

        // Android için bildirim kanalı oluştur
        if (Platform.OS === 'android') {
            await Notifications.setNotificationChannelAsync('default', {
                name: 'Modi Bildirimleri',
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#FF231F7C',
            });
        }

        return true;
    } catch (error) {
        console.log('Bildirim hatası:', error);
        return false;
    }
}

// --- STYLES (DÜZELTİLMİŞ VE TAMAMLANMIŞ VERSİYON) ---
// --- STYLES (GÖRSELE UYGUN MODERN TASARIM) ---
// --- STYLES (GÖRSELDEKİ HAP TASARIM + SENİN İKONLARIN) ---
const styles = StyleSheet.create({
    topBar: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, alignItems: 'center' },
    fishBadge: { backgroundColor: '#fef3c7', padding: 8, borderRadius: 12 },

    // --- GÜNCELLENEN NAVBAR (HAP ŞEKLİ) ---
    navBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: 'white',
        paddingHorizontal: 20, // Kenarlardan boşluk
        paddingVertical: 12,   // Dikey incelik
        marginHorizontal: 20,  // Ekran kenarlarından içeri (Hap görünümü için)
        marginBottom: 30,      // Havada durma efekti
        borderRadius: 40,      // Tam oval (hap) şekli
        // Gölge Efektleri (Görseldeki gibi soft gölge)
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.1,
        shadowRadius: 20,
        elevation: 10
    },

    // --- ORTA BUTON (BÜYÜK TURUNCU - SENİN İKONUNLA) ---
    moodFab: {
        top: -35, // Çubuğun üzerine çıkması için
        width: 70,
        height: 70,
        borderRadius: 35,
        backgroundColor: '#f97316',
        justifyContent: 'center',
        alignItems: 'center',
        // Buton Gölgesi ve Çerçevesi
        shadowColor: '#f97316',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.4,
        shadowRadius: 15,
        elevation: 10,
        borderWidth: 5,
        borderColor: '#fff7ed' // Arka planla uyumlu kalın çerçeve
    },

    // --- SOHBET BUTONU (YUKARI ALINDI) ---
    chatFab: {
        position: 'absolute',
        bottom: 120, // Navbar'ın üzerine binmemesi için yukarı alındı
        right: 20,
        backgroundColor: '#f97316',
        padding: 16,
        borderRadius: 30,
        zIndex: 50,
        elevation: 5
    },

    // --- NAVBAR METİNLERİ (YENİ EKLENDİ) ---
    navText: {
        fontSize: 10,
        fontWeight: '600',
        marginTop: 2,
        color: '#9ca3af'
    },
    navTextActive: {
        color: '#f97316',
        fontWeight: 'bold'
    },

    // ... (AŞAĞIDAKİ TÜM STİLLER SENİN KODUNDAN KORUNDU) ...
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    input: { backgroundColor: '#fff', padding: 12, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: '#ddd' },
    primaryBtn: { backgroundColor: '#f97316', padding: 14, borderRadius: 12, alignItems: 'center' },
    toolCard: { flexDirection: 'row', backgroundColor: 'white', padding: 16, borderRadius: 16, marginBottom: 12, alignItems: 'center', elevation: 2 },
    postCard: { backgroundColor: 'white', padding: 16, borderRadius: 16, marginBottom: 10 },
    articleCard: { flexDirection: 'row', backgroundColor: 'white', padding: 12, borderRadius: 16, marginBottom: 10, alignItems: 'center' },
    statCard: { backgroundColor: 'white', padding: 16, borderRadius: 16, width: '48%', alignItems: 'center' },
    postInputCard: { marginBottom: 16 },

    // Auth Stilleri
    authContainer: { flex: 1, backgroundColor: '#fff7ed', justifyContent: 'center', padding: 20 },
    authCard: { backgroundColor: 'white', borderRadius: 30, paddingVertical: 40, paddingHorizontal: 24, width: '100%', shadowColor: '#fb923c', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.1, shadowRadius: 20, elevation: 10 },
    authHeader: { alignItems: 'center', marginBottom: 30 },
    mascotContainer: { marginBottom: 10 },
    heartIcon: { position: 'absolute', top: 0, right: -10, transform: [{ rotate: '15deg' }] },
    authTitle: { fontSize: 28, fontWeight: 'bold', color: '#111827', marginBottom: 4 },
    authSubtitle: { fontSize: 14, color: '#9ca3af' },
    formContainer: { gap: 16 },
    authInput: { backgroundColor: '#f3f4f6', borderRadius: 12, padding: 16, fontSize: 14, color: '#374151' },
    passwordContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f3f4f6', borderRadius: 12, paddingHorizontal: 16 },
    authPasswordInput: { flex: 1, paddingVertical: 16, fontSize: 14, color: '#374151' },
    mainButton: { flexDirection: 'row', backgroundColor: '#f97316', paddingVertical: 16, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 10, shadowColor: '#f97316', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
    mainButtonText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
    optionsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
    rememberMeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    checkboxBase: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#fb923c', alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
    checkboxChecked: { backgroundColor: '#fff7ed' },
    optionText: { fontSize: 12, color: '#6b7280' },
    forgotPassText: { fontSize: 12, fontWeight: 'bold', color: '#f97316' },
    footerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 20, borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 20 },
    footerText: { color: '#9ca3af', fontSize: 14 },
    footerLink: { color: '#f97316', fontWeight: 'bold', fontSize: 14 },
    registerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 30 },
    backButton: { padding: 8, borderRadius: 12 },
    registerTitle: { fontSize: 20, fontWeight: 'bold', color: '#111827' },

    // Ses ve Modal Stilleri
    soundPanel: { position: 'absolute', top: 70, right: 20, width: 250, backgroundColor: 'white', padding: 15, borderRadius: 20, elevation: 10, zIndex: 50 },
    popupContainer: { position: 'absolute', top: 100, right: 20, zIndex: 100 },
    popupContent: { backgroundColor: 'white', padding: 16, borderRadius: 16, width: 280, shadowColor: '#000', shadowOpacity: 0.2, elevation: 5 },
    popupLeftBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: '#a5b4fc', borderTopLeftRadius: 16, borderBottomLeftRadius: 16 },
    popupBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#4f46e5', padding: 10, borderRadius: 8 },
    notifContainer: { position: 'absolute', top: 50, left: 20, right: 20, zIndex: 99 },
    notifContent: { flexDirection: 'row', backgroundColor: 'white', borderRadius: 16, padding: 12, shadowColor: '#000', shadowOpacity: 0.1, elevation: 4 },
    notifBar: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: '#6366f1', borderTopLeftRadius: 16, borderBottomLeftRadius: 16 },
    textArea: { backgroundColor: 'white', borderRadius: 16, padding: 16, height: 120, textAlignVertical: 'top', marginBottom: 20 },
    optionBtnPrimary: { backgroundColor: '#4f46e5', padding: 14, borderRadius: 10, alignItems: 'center' },
    optionBtnSecondary: { backgroundColor: '#e0e7ff', padding: 14, borderRadius: 10, alignItems: 'center' },
    optionBtnNeutral: { backgroundColor: '#f3f4f6', padding: 14, borderRadius: 10, alignItems: 'center' },
    optionBtnOutline: { borderWidth: 1, borderColor: '#e5e7eb', padding: 14, borderRadius: 10, alignItems: 'center' },
    recCard: { backgroundColor: 'white', padding: 16, borderRadius: 16, marginBottom: 20, borderWidth: 1, borderColor: '#fed7aa' },
});

// ... (senin kodların ve styles objesi burada bitiyor)
// --- YENİ ÖZEL BİLEŞEN: MIRMIR NEFESİ (4-4-4 TEKNİĞİ) ---

// --- EKSİK OLAN ANA APP BİLEŞENİ ---
// Bu kısmı dosyanın en altına ekle:

// --- GÜNCELLENMİŞ VE EKSİKSİZ APP BİLEŞENİ ---
// Dosyanın en altındaki App fonksiyonunu bununla değiştir:

// --- YENİ BİLEŞEN: UZAY TEMASI İÇİN KAYAN YILDIZLAR ---
const StarryBackground = () => {
    // Rastgele 20 yıldız oluştur
    const stars = Array.from({ length: 20 }).map((_, i) => ({
        id: i,
        left: Math.random() * width, // Rastgele yatay konum
        top: Math.random() * height, // Rastgele dikey konum
        size: Math.random() * 3 + 2, // Rastgele boyut
        anim: useRef(new Animated.Value(0)).current, // Parlama animasyonu
        duration: Math.random() * 3000 + 2000 // Rastgele hız
    }));

    useEffect(() => {
        stars.forEach(star => {
            Animated.loop(
                Animated.sequence([
                    Animated.timing(star.anim, { toValue: 1, duration: star.duration, useNativeDriver: true }),
                    Animated.timing(star.anim, { toValue: 0.2, duration: star.duration, useNativeDriver: true })
                ])
            ).start();
        });
    }, []);

    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {stars.map(star => (
                <Animated.View
                    key={star.id}
                    style={{
                        position: 'absolute',
                        left: star.left,
                        top: star.top,
                        width: star.size,
                        height: star.size,
                        borderRadius: star.size / 2,
                        backgroundColor: 'white',
                        opacity: star.anim,
                        shadowColor: 'white', shadowOpacity: 0.8, shadowRadius: 5
                    }}
                />
            ))}
        </View>
    );
};
// --- YENİ: REKLAM SİMÜLASYONU MODALI (3 SANİYE BEKLETİR) ---
const ReklamSimulasyonModal = ({ visible, onReward, onClose }) => {
    const [timer, setTimer] = useState(3);

    useEffect(() => {
        let interval;
        if (visible) {
            setTimer(3); // Sayacı başlat
            interval = setInterval(() => {
                setTimer((prev) => {
                    if (prev === 1) {
                        clearInterval(interval);
                        // Otomatik kapatma yerine kullanıcı "Kapat"a basınca ödül verilsin
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [visible]);

    if (!visible) return null;

    return (
        <Modal visible={true} transparent={true} animationType="fade">
            <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' }}>
                <View style={{ width: '80%', backgroundColor: '#111827', borderRadius: 20, padding: 30, alignItems: 'center' }}>
                    <Activity size={48} color="#f97316" style={{ marginBottom: 20 }} />
                    <Text style={{ color: 'white', fontSize: 18, fontWeight: 'bold', marginBottom: 10 }}>Sponsorlu İçerik</Text>
                    
                    {timer > 0 ? (
                        <Text style={{ color: '#9ca3af', fontSize: 14 }}>Ödül için {timer} saniye...</Text>
                    ) : (
                        <View style={{ alignItems: 'center' }}>
                            <Text style={{ color: '#4ade80', fontSize: 16, fontWeight: 'bold', marginBottom: 20 }}>Teşekkürler! 🎉</Text>
                            <TouchableOpacity 
                                onPress={() => { onClose(); onReward(); }} 
                                style={{ backgroundColor: '#f97316', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 24 }}
                            >
                                <Text style={{ color: 'white', fontWeight: 'bold' }}>Ödülü Al</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </View>
        </Modal>
    );
};
// --- YENİ: BUTON İÇİ CE-EE YAPAN KEDİ (AŞAĞIDAN YAVAŞÇA ÇIKAN) ---
// --- YENİ: BUTON İÇİ CE-EE YAPAN KEDİ (AŞAĞIDAN YAVAŞÇA ÇIKAN) ---
const RunningCatButtonAnim = () => {
    // Kedi başlangıçta butonun altında saklanıyor (Y ekseninde 50 birim aşağıda)
    const peekAnim = useRef(new Animated.Value(50)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                // 1. ADIM: Yavaşça ve tatlı bir yaylanmayla yukarı (ortaya) çık
                Animated.spring(peekAnim, {
                    toValue: 0,
                    friction: 6, // Yumuşaklık ayarı
                    tension: 30, // Hız ayarı
                    useNativeDriver: true
                }),
                // 2. ADIM: Ortada bekle (Kullanıcıyla göz teması kurar gibi)
                Animated.delay(800),
                // 3. ADIM: Yavaşça aşağı süzülerek saklan
                Animated.timing(peekAnim, {
                    toValue: 50,
                    duration: 600,
                    useNativeDriver: true
                })
            ])
        ).start();
    }, []);

    return (
        // overflow: 'hidden' çok önemli, kedi aşağı inince butonun dışına taşmasın
        <View style={{ overflow: 'hidden', width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={{ transform: [{ translateY: peekAnim }] }}>
                {/* Sade kedi kafası */}
                <Cat size={30} color="white" fill="white" />
            </Animated.View>
        </View>
    );
};
// --- YENİ: SOHBET AÇILIRKEN ÇIKAN PATİ ANİMASYONU ---
const PawChatLoadingAnim = () => {
    const scaleAnim = useRef(new Animated.Value(0)).current; // Küçükten büyüğe
    const rotateAnim = useRef(new Animated.Value(0)).current; // Hafif dönme

    useEffect(() => {
        Animated.parallel([
            Animated.spring(scaleAnim, {
                toValue: 1,
                friction: 5,
                tension: 40,
                useNativeDriver: true
            }),
            Animated.timing(rotateAnim, {
                toValue: 1,
                duration: 400,
                useNativeDriver: true
            })
        ]).start();
    }, []);

    const spin = rotateAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['-30deg', '0deg']
    });

    return (
        <View style={{
            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
            alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, // En üstte görünsün
            backgroundColor: 'rgba(255,247,237, 0.6)' // Hafif şeffaf turuncu arka plan
        }}>
            <Animated.View style={{ transform: [{ scale: scaleAnim }, { rotate: spin }] }}>
                <View style={{
                    width: 100, height: 100, borderRadius: 50,
                    backgroundColor: 'white', alignItems: 'center', justifyContent: 'center',
                    shadowColor: '#f97316', shadowOpacity: 0.3, shadowRadius: 10, elevation: 10
                }}>
                    <PawPrint size={60} color="#f97316" fill="#f97316" />
                </View>
            </Animated.View>
        </View>
    );
};

// --- ANA UYGULAMA BİLEŞENİ ---
// --- ANA UYGULAMA BİLEŞENİ (TÜM ÖZELLİKLER KORUNDU + GÜNLÜK GÖREV HAFIZASI EKLENDİ ✅) ---
// --- ANA UYGULAMA BİLEŞENİ (HEM AKILLI GÖREVLER HEM REKLAM SİSTEMİ BİRLEŞTİRİLDİ ✅) ---
// --- ANA UYGULAMA BİLEŞENİ (FİNAL DÜZELTİLMİŞ) ---
// --- ANA UYGULAMA BİLEŞENİ (FİNAL VE HATASIZ ✅) ---
export default function App() {
    // 1. STATE TANIMLARI
    const [user, setUser] = useState(null);
    const [suggestedMeditation, setSuggestedMeditation] = useState(null);
    const [videoBitti, setVideoBitti] = useState(false);

    // GÜNLÜK GÖREVLER STATE'İ (Başlangıçta boş, DB'den dolacak)
    const [dailyTasks, setDailyTasks] = useState([]);

    // --- REKLAM STATE ---
    const [adModalVisible, setAdModalVisible] = useState(false);
    const [pendingReward, setPendingReward] = useState(null); // 'chat_bonus', 'rent_cat', 'fish_bonus'

    // UI State'leri
    const [isMoodLoading, setIsMoodLoading] = useState(false);
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [moodModalVisible, setMoodModalVisible] = useState(false);
    const [currentMood, setCurrentMood] = useState(DUYGULAR.SAKIN);
    const [chatVisible, setChatVisible] = useState(false);
    const [userProfileVisible, setUserProfileVisible] = useState(false);
    const [marketVisible, setMarketVisible] = useState(false);
    const [soundPanelVisible, setSoundPanelVisible] = useState(false);
    const [activeTab, setActiveTab] = useState('home');
    const [activeBlogPost, setActiveBlogPost] = useState(null);
    const [secondMenuTab, setSecondMenuTab] = useState('araclar');
    const [activeTool, setActiveTool] = useState(null);
    const [activeJourney, setActiveJourney] = useState(null);
    const [activeMeditation, setActiveMeditation] = useState(null);

    // --- GÜNLÜK GÖREVLER HAVUZU ---
    const GOREV_HAVUZU = [
        { id: 'su', text: '1 Bardak Su İç 💧', xp: 10 },
        { id: 'nefes', text: '3 Derin Nefes Al 🌬️', xp: 15 },
        { id: 'yuruyus', text: '5 dk Yürüyüş Yap 🚶', xp: 20 },
        { id: 'gulumse', text: 'Aynada Gülümse 😊', xp: 10 },
        { id: 'gunes', text: 'Güneş Işığı Gör ☀️', xp: 15 },
        { id: 'muzik', text: 'Favori Şarkını Dinle 🎵', xp: 10 },
        { id: 'kitap', text: '5 Sayfa Kitap Oku 📖', xp: 20 },
        { id: 'defter', text: 'Bir Şey Yaz 📝', xp: 15 },
        { id: 'telefonsuz', text: '10 dk Telefonsuz Kal 📵', xp: 25 },
        { id: 'temizlik', text: 'Odanı Topla 🧹', xp: 15 },
        { id: 'germe', text: '5 dk Germe Hareketi 🤸', xp: 20 },
        { id: 'meditasyon', text: '2 dk Sessizlik 🧘', xp: 20 },
        { id: 'tesekkur', text: 'Birine Teşekkür Et 💌', xp: 15 },
        { id: 'ellerini_yika', text: 'Ellerini Özenle Yıka 🧼', xp: 10 },
        { id: 'postur', text: 'Dik Otur (5 dk) 🪑', xp: 10 },
        { id: 'bitki', text: 'Bitki/Çiçeğe Bak 🌿', xp: 10 },
        { id: 'hava_al', text: 'Pencereyi Aç, Hava Al 🌬️', xp: 10 },
        { id: 'selfie', text: 'Gülümseyen Selfie Çek 📸', xp: 15 },
    ];

    // --- REKLAM MANTIĞI ---
    const triggerAd = (rewardType, data = null) => {
        setPendingReward({ type: rewardType, data });
        setAdModalVisible(true);
    };

    const handleAdReward = () => {
        setAdModalVisible(false);
        if (!pendingReward) return;

        if (pendingReward.type === 'chat_bonus') {
            const currentCount = user.dailyChatCount || 0;
            const updatedUser = { ...user, dailyChatCount: currentCount - 5 };
            setUser(updatedUser);
            saveUserToDB(updatedUser);
            Alert.alert("Başarılı! 🎉", "5 yeni mesaj hakkı kazandın.");
        } else if (pendingReward.type === 'rent_cat') {
            const cat = pendingReward.data;
            const updatedUser = { 
                ...user, 
                inventory: { 
                    ...user.inventory, 
                    irklar: [...(user.inventory.irklar || []), cat.id] 
                } 
            };
            setUser(updatedUser);
            saveUserToDB(updatedUser);
            Alert.alert("Kiralandı! 🐱", `${cat.ad} seninle!`);
        } else if (pendingReward.type === 'fish_bonus') {
            const updatedUser = { ...user, stats: { ...user.stats, fish: (user.stats.fish || 0) + 50 } };
            setUser(updatedUser);
            saveUserToDB(updatedUser);
            Alert.alert("Tebrikler! 🐟", "50 Balık kazandın!");
        }
        setPendingReward(null);
    };

    // --- AKILLI GÜNLÜK GÖREV & SAYAÇ KONTROLÜ ---
    const checkAndSetDailyTasks = (userData) => {
        const today = getLocalISODate();
        if (userData.dailyTasksData && userData.dailyTasksData.date === today) {
            setDailyTasks(userData.dailyTasksData.tasks);
        } else {
            const shuffled = [...GOREV_HAVUZU].sort(() => Math.random() - 0.5);
            const newTasks = shuffled.slice(0, 4).map(task => ({ ...task, completed: false }));
            setDailyTasks(newTasks);
            const updatedUser = { 
                ...userData, 
                dailyTasksData: { date: today, tasks: newTasks },
                dailyChatCount: 0 
            };
            setUser(updatedUser);
            saveUserToDB(updatedUser);
        }
    };

 // --- TOPLULUK DUVARI (CANLI VERİTABANI BAĞLANTILI 🔥) ---
    
    // 1. Sabit Mesajlar (Asla Silinmeyecekler)
    const SABIT_POSTLAR = [
        { id: 101, text: "Bugün kendimle ilgilenmek için harika bir gün! 🌞", tag: 'motivasyon', timeAgo: 'Sabit', avatarId: 'soft_01', isFixed: true },
        { id: 102, text: "Nefes egzersizleri gerçekten işe yarıyor.", tag: 'anksiyete', timeAgo: 'Sabit', avatarId: 'soft_03', isFixed: true }
    ];

    // 2. Mesaj Listesi State'i
    const [communityPosts, setCommunityPosts] = useState(SABIT_POSTLAR);

    // 3. Veritabanını Dinle (Gerçek Zamanlı & 7 Gün Kuralı)
    useEffect(() => {
        // 'posts' koleksiyonuna bağlan ve tarihe göre sırala
        const q = query(collection(db, "posts"), orderBy("createdAt", "desc"));
        
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const now = Date.now();
            const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000; // 7 Gün Kuralı

            const livePosts = [];
            snapshot.forEach((doc) => {
                const data = doc.data();
                // 7 Günden eskiyse listeye alma (Otomatik Temizlik)
                if (data.createdAt && (now - data.createdAt < ONE_WEEK_MS)) {
                    livePosts.push({
                        id: doc.id,
                        text: data.text,
                        tag: data.tag,
                        avatarId: data.avatarId,
                        timeAgo: formatTimeAgo(data.createdAt), // Yardımcı fonk. ile hesapla
                        createdAt: data.createdAt
                    });
                }
            });

            // Sabit postlarla canlı postları birleştir
            setCommunityPosts([...SABIT_POSTLAR, ...livePosts]);
        });

        return () => unsubscribe(); // Çıkışta dinlemeyi durdur
    }, []);
// ============================================================
    // 🧠 AKILLI GEZİNME SİSTEMİ (GEÇMİŞ TAKİBİ + GERİ TUŞU)
    // ============================================================

    // 1. Gezilen Sayfaları Tutan Hafıza
    const [tabHistory, setTabHistory] = useState(['home']); 
    const isBackNav = useRef(false); // Geri tuşuyla mı geldik? (Kontrol Bayrağı)

    // 2. Sayfa Değişimlerini İzle ve Kaydet
    useEffect(() => {
        // Eğer bu değişimi geri tuşu yaptıysa, hafızaya tekrar ekleme!
        if (isBackNav.current) {
            isBackNav.current = false;
            return;
        }

        // Yeni bir sayfaya geçildiyse hafızaya ekle
        setTabHistory(prev => {
            const lastPage = prev[prev.length - 1];
            // Eğer son sayfa zaten buysa tekrar ekleme (Çift kayıt önlemi)
            if (lastPage !== activeTab) {
                return [...prev, activeTab];
            }
            return prev;
        });
    }, [activeTab]);

    // 3. Donanım Geri Tuşu Mantığı (Android)
    useEffect(() => {
        const backAction = () => {
            // A) Öncelik: Açık Pencereleri (Modalları) Kapat
            if (adModalVisible) { setAdModalVisible(false); return true; }
            if (suggestedMeditation) { setSuggestedMeditation(null); return true; }
            if (activeBlogPost) { setActiveBlogPost(null); return true; }
            if (activeTool) { setActiveTool(null); return true; }
            if (activeJourney) { setActiveJourney(null); return true; }
            if (activeMeditation) { setActiveMeditation(null); return true; }
            if (soundPanelVisible) { setSoundPanelVisible(false); return true; }
            if (marketVisible) { setMarketVisible(false); return true; }
            if (userProfileVisible) { setUserProfileVisible(false); return true; }
            if (chatVisible) { setChatVisible(false); return true; }
            if (moodModalVisible) { setMoodModalVisible(false); return true; }

            // B) Öncelik: Sayfa Geçmişinde Geri Git
            if (tabHistory.length > 1) {
                // Geçmiş listesinin kopyasını al
                const newHistory = [...tabHistory];
                newHistory.pop(); // Şu anki sayfayı listeden at
                const previousTab = newHistory[newHistory.length - 1]; // Bir öncekini bul
                
                setTabHistory(newHistory); // Hafızayı güncelle
                isBackNav.current = true;  // Sisteme "Bu bir geri dönüştür" de (Tekrar kaydetmesin)
                setActiveTab(previousTab); // O sayfaya git
                return true; // Çıkışı engelle
            }

            // C) Öncelik: Geçmiş bittiyse (Ana sayfadaysan) Çıkış
            return false;
        };

        const backHandler = BackHandler.addEventListener('hardwareBackPress', backAction);
        return () => backHandler.remove();
    }, [
        adModalVisible, suggestedMeditation, activeBlogPost, activeTool, 
        activeJourney, activeMeditation, soundPanelVisible, marketVisible, 
        userProfileVisible, chatVisible, moodModalVisible, 
        tabHistory // Artık geçmişi de takip ediyor
    ]);
    // --- YARDIMCI FONKSİYONLAR (MEVCUT ÖZELLİKLER KORUNDU ✅) ---
    const handleOpenChat = () => {
        setIsChatLoading(true); 
        setTimeout(() => {
            setIsChatLoading(false);
            setChatVisible(true);
        }, 1200);
    };
    
    // XP Ekleme (KORUNDU)
    const addXP = (amount) => {
        if (!user) return;
        const newXP = user.xp + amount;
        const newUser = {
            ...user,
            xp: newXP,
            level: calculateLevel(newXP),
            stats: { ...user.stats, fish: user.stats.fish + Math.floor(amount / 2) }
        };
        setUser(newUser);
        saveUserToDB(newUser);
        if (newXP >= 100 && user.xp < 100) Notifications.scheduleNotificationAsync({ content: { title: "İlk 100 XP! 🎉", body: "Harikasın! Modi seninle gurur duyuyor 🐾", sound: true }, trigger: { seconds: 2 } });
        if (newXP >= 500 && user.xp < 500) Notifications.scheduleNotificationAsync({ content: { title: "500 XP Efsane! 🏆", body: "Modi bayıldı sana!", sound: true }, trigger: { seconds: 2 } });
        if (newXP >= 1000 && user.xp < 1000) Notifications.scheduleNotificationAsync({ content: { title: "1000 XP Kahraman! 💎", body: "Sen bir efsanesin!", sound: true }, trigger: { seconds: 2 } });
    };

    // Sohbet XP + Sayaç (KORUNDU)
    const handleChatXp = (amount) => {
        if (!user) return;
        const newXP = user.xp + amount;
        const newChatCount = (user.dailyChatCount || 0) + 1;
        const updatedUser = { 
            ...user, 
            xp: newXP, 
            dailyChatCount: newChatCount,
            level: calculateLevel(newXP),
            stats: { ...user.stats, fish: user.stats.fish + Math.floor(amount / 2) } 
        };
        setUser(updatedUser);
        saveUserToDB(updatedUser);
    };

    // Görev Tamamlama (KORUNDU)
    const handleTaskComplete = (taskId) => {
        const updatedTasks = dailyTasks.map(task => {
            if (task.id === taskId && !task.completed) {
                addXP(task.xp);
                return { ...task, completed: true };
            }
            return task;
        });
        setDailyTasks(updatedTasks);
        if (user) {
            const today = getLocalISODate();
            const updatedUser = {
                ...user,
                dailyTasksData: { date: today, tasks: updatedTasks }
            };
            setUser(updatedUser);
            saveUserToDB(updatedUser);
        }
    };

    // Yolculuk Başlatma (KORUNDU)
    const handleStartJourney = (journeyId) => {
        const updatedUser = { ...user, startedJourneys: [...(user.startedJourneys || []), journeyId] };
        setUser(updatedUser);
        saveUserToDB(updatedUser);
        Alert.alert("Yolculuk Başladı! 🚀", "İlk günün görevi senin için açıldı.");
    };

    // Yolculuk Görev Tamamlama (KORUNDU)
    const handleJourneyTaskComplete = (taskId, xpOdul) => {
        if (user.completedJourneyTasks?.includes(taskId)) return;
        const updatedUser = {
            ...user,
            completedJourneyTasks: [...(user.completedJourneyTasks || []), taskId],
            taskCompletionTimes: { ...(user.taskCompletionTimes || {}), [taskId]: Date.now() },
            xp: user.xp + (xpOdul || 20),
            stats: { ...user.stats, fish: user.stats.fish + 5 } 
        };
        setUser(updatedUser);
        saveUserToDB(updatedUser);
    };

    // --- PAYLAŞIM GÖNDERME (ARTIK FIREBASE'E KAYDEDİYOR 🔥) ---
    const handlePostSubmit = async (text, avatarId, tag) => {
        try {
            // 1. Veriyi Hazırla
            const newPostData = {
                text: text,
                tag: tag === 'hepsi' ? 'genel' : tag,
                avatarId: avatarId,
                createdAt: Date.now(), // Sunucu saati
                userId: user.uid,      // Kimin yazdığı
                userName: user.name    // İsim
            };

            // 2. Firebase'e Ekle (Telefona değil, buluta!)
            await addDoc(collection(db, "posts"), newPostData);

            // 3. Ödül Ver (Yerel)
            addXP(5); 

        } catch (error) {
            console.error("Paylaşım hatası:", error);
            Alert.alert("Hata", "Mesajın gönderilemedi, internetini kontrol et.");
        }
    };

    // --- FIREBASE OTURUM ---
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            if (firebaseUser) {
                try {
                    const isRemembered = await AsyncStorage.getItem('beni_hatirla');
                    if (isRemembered === 'true') {
                        const savedData = await getUserFromDB();
                        if (savedData) {
                            setUser(savedData);
                            checkAndSetDailyTasks(savedData);
                        }
                    } else {
                        await signOut(auth);
                        setUser(null);
                    }
                } catch (e) { console.log("Auth Hatası:", e); }
            } else { setUser(null); }
        });
        return () => unsubscribe();
    }, []);

    // --- BİLDİRİM SİSTEMİ ---
    useEffect(() => {
        const setupNotifications = async () => {
            try {
                const hasPermission = await registerForPushNotificationsAsync();
                if (!hasPermission) return;
                await Notifications.cancelAllScheduledNotificationsAsync();
                await Notifications.scheduleNotificationAsync({
                    content: { title: "Günün nasıl geçti? 🌙", body: "Duygularını kaydetmek için Modi seni bekliyor.", sound: true },
                    trigger: { hour: 21, minute: 0, repeats: true },
                });
            } catch (error) { console.log("Bildirim hatası pas geçildi."); }
        };
        if (user) setupNotifications();
    }, [user]);

    // --- LOGIN ---
    const handleLogin = async (userData, rememberMe) => {
        try {
            if (rememberMe) await AsyncStorage.setItem('beni_hatirla', 'true');
            else await AsyncStorage.removeItem('beni_hatirla');
        } catch (e) { console.log("Beni hatırla hatası:", e); }

        const savedUser = await getUserFromDB();
        if (savedUser) {
            setUser(savedUser);
            checkAndSetDailyTasks(savedUser);
            saveUserToDB(savedUser);
        } else {
            const yepyeniKullanici = {
                ...userData, level: 1, xp: 0, stats: { fish: 50 }, moodHistory: {}, inventory: { irklar: ['sarman'], temalar: ['standart'] }, activeTheme: TEMALAR.STANDART, activeBreed: IRKLAR.SARMAN, dailyChatCount: 0,
                dailyTasksData: { date: getLocalISODate(), tasks: [...GOREV_HAVUZU].sort(() => Math.random() - 0.5).slice(0, 4).map(t => ({...t, completed: false})) }
            };
            setUser(yepyeniKullanici);
            setDailyTasks(yepyeniKullanici.dailyTasksData.tasks);
            saveUserToDB(yepyeniKullanici);
        }
    }; 

    const handleLogout = async () => { await signOut(auth); setUser(null); };

    const sendTestNotification = async () => {
        await Notifications.scheduleNotificationAsync({ content: { title: "Test Bildirimi 🧪", body: "Modi bildirimlerin çalışıyor! 🐾", sound: true }, trigger: { seconds: 2 }, });
        Alert.alert("Başarılı!", "2 saniye içinde bildirim gelecek");
    };
    
    const handleMoodSelect = (mood) => {
        setIsMoodLoading(true);
        const today = getLocalISODate();
        if (user) {
            const updatedUser = { ...user, moodHistory: { ...user.moodHistory, [today]: mood.id }, xp: user.xp + 10 };
            setUser(updatedUser);
            saveUserToDB(updatedUser);
        }
        setTimeout(() => {
            setCurrentMood(mood);
            setIsMoodLoading(false);
            const negativeMoods = ['kaygili', 'uzgun', 'ofkeli', 'yorgun', 'bunalmis', 'yalniz'];
            if (negativeMoods.includes(mood.id)) {
                const suggestion = MEDITASYONLAR.find(m => m.moodId === mood.id);
                if (suggestion) setSuggestedMeditation(suggestion);
                Notifications.scheduleNotificationAsync({ content: { title: "Modi seni düşünüyor 💙", body: "Biraz zorlanıyormuşsun. Yanındayım.", sound: true }, trigger: { seconds: 10 }, });
            }
        }, 1500);
    };

    // --- VİDEO EKRANI ---
    if (!videoBitti) {
        return (
            <TouchableOpacity activeOpacity={1} onPress={() => setVideoBitti(true)} style={{ flex: 1, backgroundColor: 'black' }}>
                <Video style={StyleSheet.absoluteFill} source={require('./assets/intro.mp4')} resizeMode={ResizeMode.CONTAIN} shouldPlay={true} isLooping={false} onPlaybackStatusUpdate={(status) => { if (status.didJustFinish) setVideoBitti(true); }} onError={() => setVideoBitti(true)} />
            </TouchableOpacity>
        );
    }

    // --- AUTH EKRANI ---
    if (!user) {
        return (
            <NegativeMoodProvider>
                <AuthFlow onLogin={handleLogin} />
            </NegativeMoodProvider>
        );
    }

    const activeBreedData = Object.values(IRKLAR).find(i => i.id === user.activeBreed?.id) || IRKLAR.SARMAN;
    const activeThemeData = Object.values(TEMALAR).find(t => t.id === user.activeTheme?.id) || TEMALAR.STANDART;

    // --- RENDER CONTENT FONKSİYONU ---
    const renderContent = () => {
        if (activeTab === 'calendar') return <TakvimSayfasi moodHistory={user.moodHistory} />;
        if (activeTab === 'blog') return <BlogEkrani posts={communityPosts} onPostSubmit={handlePostSubmit} user={user} showToast={() => {}} onYaziTikla={setActiveBlogPost} addXP={addXP} />;
        
        // Stats
        if (activeTab === 'stats') {
            return ( 
                <ScrollView style={{flex:1}} contentContainerStyle={{padding:24, paddingBottom:120}} showsVerticalScrollIndicator={false}>
                    <Text style={{fontSize:32, fontWeight:'bold', color:'#1f2937', marginBottom:4}}>Aktiviteler</Text>
                    <Text style={{fontSize:16, color:'#6b7280', marginBottom:24}}>Kendine zaman ayır</Text>
                    <View style={{flexDirection:'row', backgroundColor:'#fff7ed', borderRadius:20, padding:4, marginBottom:24}}>
                        {['araclar', 'yolculuklar', 'meditasyon'].map((tab)=><TouchableOpacity key={tab} onPress={()=>setSecondMenuTab(tab)} style={{flex:1, paddingVertical:12, alignItems:'center', borderRadius:16, backgroundColor:secondMenuTab===tab?'white':'transparent', shadowColor:'#000', shadowOpacity:secondMenuTab===tab?0.05:0, elevation:secondMenuTab===tab?2:0}}><Text style={{fontWeight:'bold', color:secondMenuTab===tab?'#f97316':'#9ca3af', fontSize:14}}>{tab==='araclar'?'Araçlar':tab==='yolculuklar'?'Yolculuklar':'Meditasyon'}</Text></TouchableOpacity>)}
                    </View>
                    {secondMenuTab==='araclar'&&(<View style={{flexDirection:'row', flexWrap:'wrap', justifyContent:'space-between'}}>{ARACLAR.map((arac)=><TouchableOpacity key={arac.id} onPress={()=>setActiveTool(arac)} style={{width:'48%', backgroundColor:'white', borderRadius:24, padding:16, marginBottom:16, shadowColor:'#000', shadowOpacity:0.05, elevation:3}}><View style={{width:48, height:48, borderRadius:14, backgroundColor:arac.bg, alignItems:'center', justifyContent:'center', marginBottom:12}}><arac.ikon size={24} color={arac.color}/></View><Text style={{fontSize:16, fontWeight:'bold', color:'#1f2937', marginBottom:4}}>{arac.ad}</Text><Text style={{fontSize:12, color:'#9ca3af', marginBottom:12}}>{arac.desc}</Text><Text style={{fontSize:12, fontWeight:'bold', color:'#f97316'}}>+{arac.odul} XP</Text></TouchableOpacity>)}</View>)}
                    {secondMenuTab==='yolculuklar'&&(<View style={{gap:16}}>{YOLCULUKLAR.map((yol)=><TouchableOpacity key={yol.id} onPress={()=>setActiveJourney(yol)} style={{backgroundColor:'white', borderRadius:24, padding:20, flexDirection:'row', alignItems:'center', shadowColor:'#000', shadowOpacity:0.05, elevation:3}}><View style={{width:64, height:64, borderRadius:20, backgroundColor:yol.bg, alignItems:'center', justifyContent:'center', marginRight:16}}><yol.ikon size={32} color={yol.color}/></View><View style={{flex:1}}><Text style={{fontSize:16, fontWeight:'bold', color:'#1f2937'}}>{yol.baslik}</Text><Text numberOfLines={1} style={{fontSize:12, color:'#6b7280'}}>{yol.aciklama}</Text></View><ChevronRight size={20} color="#d1d5db"/></TouchableOpacity>)}</View>)}
                    {secondMenuTab==='meditasyon'&&(<View style={{gap:16}}>{MEDITASYONLAR.map((med)=><TouchableOpacity key={med.id} onPress={()=>setActiveMeditation(med)} style={{backgroundColor:'white', borderRadius:24, padding:16, flexDirection:'row', alignItems:'center', shadowColor:'#000', shadowOpacity:0.05, elevation:3}}><View style={{width:56, height:56, borderRadius:18, backgroundColor:med.bg, alignItems:'center', justifyContent:'center', marginRight:16}}><med.ikon size={28} color={med.color}/></View><View style={{flex:1}}><Text style={{fontSize:16, fontWeight:'bold', color:'#1f2937'}}>{med.baslik}</Text><Text numberOfLines={2} style={{fontSize:12, color:'#6b7280', marginTop:4, lineHeight:16}}>{med.aciklama}</Text><Text style={{fontSize:12, color:'#9ca3af', marginTop:6, fontWeight:'600'}}>⏱ {med.sure}</Text></View><View style={{width:40, height:40, borderRadius:20, backgroundColor:'#fff7ed', alignItems:'center', justifyContent:'center'}}><Play size={20} color="#f97316" fill="#f97316"/></View></TouchableOpacity>)}</View>)}
                <DemoUyaris />
                </ScrollView> 
            );
        }

        // Home
        return (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 120 }}>
                {/* Kedi ve Oda */}
                <View style={{ height: 350, alignItems: 'center', justifyContent: 'center', marginBottom: 10, backgroundColor: 'transparent' }}>
                    <View style={StyleSheet.absoluteFill}>{ODA_ESYALARI.map((esya, index) => (<Text key={index} style={{ position: 'absolute', left: esya.x, top: esya.y, fontSize: 32, transform: [{ scale: esya.scale }] }}>{esya.ikon}</Text>))}</View>
                    <KawaiiKedi duygu={currentMood} seviye={user.level} etkilesimDurumu="normal" irk={activeBreedData} onSevme={(sevildi) => { if (sevildi) addXP(1); }} />
                </View>

                {/* Günlük Görevler */}
                <View style={{ marginBottom: 20 }}>
                    <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937', paddingHorizontal: 20, marginBottom: 10 }}>Günlük Görevler ✅</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
                        {dailyTasks.map(task => (
                            <TouchableOpacity key={task.id} onPress={() => handleTaskComplete(task.id)} disabled={task.completed} style={{ backgroundColor: task.completed ? '#dcfce7' : 'white', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: task.completed ? '#86efac' : '#e5e7eb', opacity: task.completed ? 0.7 : 1 }}>
                                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: task.completed ? '#16a34a' : '#d1d5db', alignItems: 'center', justifyContent: 'center', backgroundColor: task.completed ? '#16a34a' : 'transparent' }}>{task.completed && <CheckCircle2 size={12} color="white" />}</View>
                                <View><Text style={{ fontWeight: 'bold', color: task.completed ? '#15803d' : '#374151', textDecorationLine: task.completed ? 'line-through' : 'none' }}>{task.text}</Text>{!task.completed && <Text style={{ fontSize: 10, color: '#f97316', fontWeight: 'bold' }}>+{task.xp} XP</Text>}</View>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                {/* İyi Hissetme Çantası */}
                <View style={{ marginBottom: 30 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 }}>
                        <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>İyi Hissetme Çantası 🎒</Text>
                        <TouchableOpacity onPress={() => { setActiveTab('stats'); setSecondMenuTab('araclar'); }}><Text style={{ fontSize: 12, color: '#f97316', fontWeight: 'bold' }}>Tümünü Gör</Text></TouchableOpacity>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20 }}>
                        {ARACLAR.slice(0, 4).map((arac) => (
                            <TouchableOpacity key={arac.id} onPress={() => setActiveTool(arac)} style={{ width: 130, height: 150, backgroundColor: 'white', borderRadius: 20, padding: 16, marginRight: 12, justifyContent: 'space-between', elevation: 2 }}>
                                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: arac.bg, alignItems: 'center', justifyContent: 'center' }}><arac.ikon size={20} color={arac.color} /></View>
                                <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#1f2937' }} numberOfLines={2}>{arac.ad}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                {/* Hızlı Meditasyon */}
                <View style={{ marginBottom: 30 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 }}>
                        <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#1f2937' }}>Hızlı Meditasyon 🧘‍♀️</Text>
                        <TouchableOpacity onPress={() => { setActiveTab('stats'); setSecondMenuTab('meditasyon'); }}><Text style={{ fontSize: 12, color: '#f97316', fontWeight: 'bold' }}>Tümünü Gör</Text></TouchableOpacity>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20 }}>
                        {MEDITASYONLAR.slice(0, 5).map((med) => (
                            <TouchableOpacity key={med.id} onPress={() => setActiveMeditation(med)} style={{ width: 150, backgroundColor: 'white', borderRadius: 20, padding: 16, marginRight: 12, shadowColor: '#000', shadowOpacity: 0.05, elevation: 2 }}>
                                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                                    <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: med.bg, alignItems: 'center', justifyContent: 'center' }}><med.ikon size={20} color={med.color} /></View>
                                    <View style={{ backgroundColor: '#fff7ed', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 }}><Text style={{ fontSize: 10, fontWeight: 'bold', color: '#f97316' }}>{med.sure}</Text></View>
                                </View>
                                <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#1f2937', marginBottom: 4 }} numberOfLines={1}>{med.baslik}</Text>
                                <Text style={{ fontSize: 11, color: '#9ca3af' }} numberOfLines={1}>{med.odak[0]}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
                <DemoUyaris />
            </ScrollView>
        );
    };

    return (
        <NegativeMoodProvider>
            <SafeAreaView style={{ flex: 1, backgroundColor: activeThemeData.stil.backgroundColor }}>
                {isChatLoading && <PawChatLoadingAnim />}
                {user.activeTheme?.id === 'uzay' && <StarryBackground />}
                
                <ReklamSimulasyonModal visible={adModalVisible} onClose={() => setAdModalVisible(false)} onReward={handleAdReward} />

                <View style={styles.topBar}>
                    <TouchableOpacity onPress={() => setUserProfileVisible(true)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center', marginRight: 10 }}><User size={20} color="#64748B" /></View>
                        <View><Text style={{ fontSize: 16, fontWeight: 'bold', color: '#1E293B' }}>{user.name}</Text><Text style={{ fontSize: 12, color: '#64748B' }}>{currentMood.etiket}</Text></View>
                    </TouchableOpacity>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity onPress={() => setSoundPanelVisible(true)} style={{ padding: 8, backgroundColor: 'rgba(255,255,255,0.5)', borderRadius: 20 }}><Music size={20} color="#64748B" /></TouchableOpacity>
                        <TouchableOpacity onPress={() => setMarketVisible(true)} style={styles.fishBadge}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Fish size={16} color="#D97706" style={{ marginRight: 4 }} /><Text style={{ fontWeight: 'bold', color: '#B45309' }}>{user.stats.fish}</Text></View></TouchableOpacity>
                    </View>
                </View>

                <View style={{ flex: 1 }}>{renderContent()}</View>

                <TouchableOpacity onPress={handleOpenChat} style={styles.chatFab} activeOpacity={0.8}><MessageCircle size={28} color="white" /></TouchableOpacity>

                <View style={styles.navBar}>
                    <TouchableOpacity onPress={() => setActiveTab('home')} style={{ alignItems: 'center' }}><View style={{ marginBottom: 2 }}><PawPrint size={24} color={activeTab === 'home' ? '#f97316' : '#9ca3af'} /></View><Text style={[styles.navText, activeTab === 'home' && styles.navTextActive]}>Ev</Text></TouchableOpacity>
                    <TouchableOpacity onPress={() => setActiveTab('stats')} style={{ alignItems: 'center' }}><View style={{ marginBottom: 2 }}><Activity size={24} color={activeTab === 'stats' ? '#f97316' : '#9ca3af'} /></View><Text style={[styles.navText, activeTab === 'stats' && styles.navTextActive]}>Aktivite</Text></TouchableOpacity>
                    <TouchableOpacity onPress={() => setMoodModalVisible(true)} style={styles.moodFab} activeOpacity={0.9}>{isMoodLoading ? <RunningCatButtonAnim /> : <currentMood.Icon size={32} color="white" />}</TouchableOpacity>
                    <TouchableOpacity onPress={() => setActiveTab('calendar')} style={{ alignItems: 'center' }}><View style={{ marginBottom: 2 }}><Calendar size={24} color={activeTab === 'calendar' ? '#f97316' : '#9ca3af'} /></View><Text style={[styles.navText, activeTab === 'calendar' && styles.navTextActive]}>Takvim</Text></TouchableOpacity>
                    <TouchableOpacity onPress={() => setActiveTab('blog')} style={{ alignItems: 'center' }}><View style={{ marginBottom: 2 }}><BookOpen size={24} color={activeTab === 'blog' ? '#f97316' : '#9ca3af'} /></View><Text style={[styles.navText, activeTab === 'blog' && styles.navTextActive]}>Okuma</Text></TouchableOpacity>
                </View>

                <MoodWheelSelector visible={moodModalVisible} onClose={() => setMoodModalVisible(false)} onSelect={handleMoodSelect} />
                {chatVisible && <ModiSohbet kapat={() => setChatVisible(false)} currentMood={currentMood} onXPGain={handleChatXp} userChatCount={user.dailyChatCount || 0} onWatchAd={() => triggerAd('chat_bonus')} />}
                {userProfileVisible && <UserProfile user={user} kapat={() => setUserProfileVisible(false)} onLogout={handleLogout} onTestNotification={sendTestNotification} onUpdateUser={(u) => {setUser(u); saveUserToDB(u);}} />}
                
                {marketVisible && <MarketModal kapat={() => setMarketVisible(false)} bakiye={user.stats.fish} mevcutIrk={activeBreedData} mevcutTema={activeThemeData} envanter={user.inventory} userLevel={user.level} 
                    satinAl={async (tur, item) => { 
                        if (tur === 'kirala') { triggerAd('rent_cat', item); return; } 
                        if (tur === 'izle_kazan') { triggerAd('fish_bonus'); return; }
                        if (tur === 'askida') {
                            if (user.stats.fish >= 50) {
                                const newFish = user.stats.fish - 50;
                                const updatedUser = { ...user, stats: { ...user.stats, fish: newFish } };
                                setUser(updatedUser); saveUserToDB(updatedUser);
                                try {
                                    const usersRef = collection(db, "users"); const snapshot = await getDocs(usersRef); const allUsers = [];
                                    snapshot.forEach((doc) => { if (doc.id !== user.uid) allUsers.push({ id: doc.id, ...doc.data() }); });
                                    if (allUsers.length > 0) {
                                        const randomIndex = Math.floor(Math.random() * allUsers.length); const luckyUser = allUsers[randomIndex];
                                        const luckyUserRef = doc(db, "users", luckyUser.id); const currentLuckyFish = luckyUser.stats?.fish || 0;
                                        await updateDoc(luckyUserRef, { "stats.fish": currentLuckyFish + 10 });
                                        Alert.alert("Harikasın! 🎁", `Hediye paketin ${luckyUser.name || 'bir arkadaşa'} ulaştı!`); addXP(30);
                                    } else { Alert.alert("Bilgi", "Şu an başka kullanıcı yok, hediyeni havuza bıraktık. 🐾"); addXP(30); }
                                } catch (error) { console.log("Hediye hatası:", error); Alert.alert("Hata", "Bağlantı sorunu, balıklar iade."); setUser(user); }
                            } else { Alert.alert("Yetersiz Balık"); } return;
                        }
                        if (user.stats.fish >= item.fiyatDegeri) { 
                            if (item.satinalmaTuru !== 'tl' && user.level < item.minLevel) { Alert.alert("Seviye Yetersiz 🔒", `Lvl ${item.minLevel} gerekli.`); return; }
                            setUser(prev => { const u = { ...prev, stats: { ...prev.stats, fish: prev.stats.fish - item.fiyatDegeri }, inventory: { ...prev.inventory, [tur === 'irk' ? 'irklar' : 'temalar']: [...prev.inventory[tur === 'irk' ? 'irklar' : 'temalar'], item.id] } }; saveUserToDB(u); return u; }); 
                            Alert.alert("Hayırlı Olsun!", `${item.ad} alındı.`); 
                        } else { Alert.alert("Yetersiz Balık"); } 
                    }} 
                    irkDegistir={(irk) => { setUser({ ...user, activeBreed: irk }); saveUserToDB({ ...user, activeBreed: irk }); }} 
                    temaDegistir={(tema) => { setUser({ ...user, activeTheme: tema }); saveUserToDB({ ...user, activeTheme: tema }); }} 
                />}
                
                {activeTool && activeTool.id === 'mirmir_nefesi' && <MirmirNefesiModal onClose={() => setActiveTool(null)} onComplete={() => { addXP(15); setActiveTool(null); }} />}
                {activeTool && activeTool.id === 'endise_kutusu' && <EndiseKutusu kapat={() => setActiveTool(null)} onTamamla={() => { addXP(15); setActiveTool(null); }} />}
                {activeTool && activeTool.id === 'dusunce_yumagi' && <DusunceYumagiModal onClose={() => setActiveTool(null)} onComplete={() => { addXP(20); setActiveTool(null); }} />}
                {activeTool && !['mirmir_nefesi', 'endise_kutusu', 'dusunce_yumagi'].includes(activeTool.id) && <AktiviteModal type={activeTool.id} id={activeTool.id} baslik={activeTool.ad} kapat={() => setActiveTool(null)} onTamamla={() => { addXP(activeTool.odul); setActiveTool(null); }} onRecommend={(recId) => { setActiveTool(null); const f = YOLCULUKLAR.find(y => y.id === recId); if (f) setActiveJourney(f); }} />}
                {activeJourney && <YolculukDetay yolculuk={activeJourney} tamamlananlar={user.completedJourneyTasks || []} tamamlanmaZamanlari={user.taskCompletionTimes || {}} baslatilmis={user.startedJourneys?.includes(activeJourney.id)} onBaslat={() => handleStartJourney(activeJourney.id)} kapat={() => setActiveJourney(null)} onGorevAc={(gorev, isDone) => Alert.alert(gorev.baslik, gorev.rehber, [{ text: "Tamam" }, { text: "Yaptım!", onPress: () => !isDone && handleJourneyTaskComplete(gorev.id) }])} />}
                {activeMeditation && <MeditasyonOynatici meditasyon={activeMeditation} kapat={() => setActiveMeditation(null)} onTamamla={() => { addXP(20); setActiveMeditation(null); }} />}
                {soundPanelVisible && <SoundPanel onClose={() => setSoundPanelVisible(false)} />}
                {activeBlogPost && <BlogDetay yazi={activeBlogPost} kapat={() => setActiveBlogPost(null)} begenildi={false} onBegen={() => addXP(5)} />}
                {suggestedMeditation && <MeditationSideDrawer suggestion={suggestedMeditation} onClose={() => setSuggestedMeditation(null)} onStart={() => { setSuggestedMeditation(null); setActiveMeditation(suggestedMeditation); setActiveTab('stats'); setSecondMenuTab('meditasyon'); }} />}
            </SafeAreaView>
        </NegativeMoodProvider>
    );
}