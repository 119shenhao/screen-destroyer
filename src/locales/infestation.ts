import type { Locale } from '../i18n.ts';

export type InfestationKey = 'allBugsEliminated' | 'bugsEliminated' | 'screenDestroyed' | 'playAgain';
type RoundStrings = readonly [title: string, kills: string, screen: string, replay: string];

export const roundStrings = {
  en: ['All Bugs Eliminated!', 'Bugs eliminated', 'Screen destroyed', 'Play Again'],
  'zh-Hans': ['虫子已全部清除！', '消灭虫子', '屏幕破坏', '再玩一次'],
  'zh-Hant': ['蟲子已全部清除！', '消滅蟲子', '螢幕破壞', '再玩一次'],
  ja: ['虫をすべて駆除しました！', '駆除した虫', '画面の破壊率', 'もう一度遊ぶ'],
  ko: ['벌레를 모두 제거했습니다!', '제거한 벌레', '화면 파괴율', '다시 플레이'],
  'es-MX': ['¡Eliminaste todos los insectos!', 'Insectos eliminados', 'Pantalla destruida', 'Jugar de nuevo'],
  'pt-BR': ['Você eliminou todos os insetos!', 'Insetos eliminados', 'Tela destruída', 'Jogar novamente'],
  fr: ['Tous les insectes ont été éliminés !', 'Insectes éliminés', 'Écran détruit', 'Rejouer'],
  de: ['Alle Insekten beseitigt!', 'Beseitigte Insekten', 'Bildschirm zerstört', 'Erneut spielen'],
  ru: ['Все насекомые уничтожены!', 'Уничтожено насекомых', 'Экран разбит', 'Играть снова'],
  it: ['Hai eliminato tutti gli insetti!', 'Insetti eliminati', 'Schermo distrutto', 'Gioca ancora'],
  tr: ['Tüm böcekler yok edildi!', 'Yok edilen böcekler', 'Ekran hasarı', 'Tekrar oyna'],
  id: ['Semua serangga telah dibasmi!', 'Serangga dibasmi', 'Layar hancur', 'Main lagi'],
  vi: ['Đã diệt hết côn trùng!', 'Côn trùng đã diệt', 'Màn hình đã phá', 'Chơi lại'],
  th: ['กำจัดแมลงหมดแล้ว!', 'แมลงที่กำจัด', 'ความเสียหายของหน้าจอ', 'เล่นอีกครั้ง'],
  hi: ['सभी कीड़े खत्म हो गए!', 'मारे गए कीड़े', 'स्क्रीन का नुकसान', 'फिर खेलें'],
  ar: ['تم القضاء على كل الحشرات!', 'الحشرات التي أُبيدت', 'تحطيم الشاشة', 'العب مجددًا'],
  pl: ['Wszystkie owady wyeliminowane!', 'Wyeliminowane owady', 'Zniszczenie ekranu', 'Zagraj ponownie'],
  nl: ['Alle insecten zijn uitgeroeid!', 'Uitgeroeide insecten', 'Scherm vernield', 'Opnieuw spelen'],
  uk: ['Усіх комах знищено!', 'Знищено комах', 'Екран зруйновано', 'Грати знову'],
  ms: ['Semua serangga telah dihapuskan!', 'Serangga dihapuskan', 'Skrin musnah', 'Main lagi'],
  sv: ['Alla insekter är borta!', 'Utrotade insekter', 'Skärmen förstörd', 'Spela igen'],
  da: ['Alle insekter er udryddet!', 'Udryddede insekter', 'Skærmen ødelagt', 'Spil igen'],
  nb: ['Alle insektene er utryddet!', 'Utryddede insekter', 'Skjermen ødelagt', 'Spill igjen'],
  fi: ['Kaikki hyönteiset on hävitetty!', 'Hävitetyt hyönteiset', 'Näyttö tuhottu', 'Pelaa uudelleen'],
  cs: ['Všechen hmyz byl zlikvidován!', 'Zlikvidovaný hmyz', 'Rozbití obrazovky', 'Hrát znovu'],
  ro: ['Ai eliminat toate insectele!', 'Insecte eliminate', 'Ecran distrus', 'Joacă din nou'],
  hu: ['Minden rovar elpusztult!', 'Elpusztított rovarok', 'Képernyő sérülése', 'Új játék'],
  el: ['Εξολόθρευσες όλα τα έντομα!', 'Έντομα που εξολοθρεύτηκαν', 'Καταστροφή οθόνης', 'Παίξε ξανά'],
  he: ['כל החרקים חוסלו!', 'חרקים שחוסלו', 'המסך נהרס', 'לשחק שוב'],
} satisfies Record<Locale, RoundStrings>;

const fields: readonly InfestationKey[] = ['allBugsEliminated', 'bugsEliminated', 'screenDestroyed', 'playAgain'];
export function roundTranslation(locale: Locale, key: string) {
  return roundStrings[locale][fields.indexOf(key as InfestationKey)];
}
