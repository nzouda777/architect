import { useId, type ReactNode } from "react";
import type { IdJeu } from "./demonstration";
import css from "./Monde.module.css";

// Dessins de la carte et des jeux, repris de reference/source/Monde.dc.html.

export function CielCarte() {
  const id = useId();
  return (
    <svg viewBox="0 0 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={css.ciel}>
      <defs>
        <linearGradient id={`${id}ciel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1b55" />
          <stop offset=".55" stopColor="#1b57ad" />
          <stop offset="1" stopColor="#2f8fc4" />
        </linearGradient>
        <linearGradient id={`${id}au1`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#45e0b0" stopOpacity="0" />
          <stop offset="1" stopColor="#45e0b0" stopOpacity=".62" />
        </linearGradient>
        <linearGradient id={`${id}au2`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cd0f2" stopOpacity="0" />
          <stop offset="1" stopColor="#7cd0f2" stopOpacity=".5" />
        </linearGradient>
      </defs>
      <rect width="1280" height="800" fill={`url(#${id}ciel)`} />
      <circle cx="61" cy="17" r="1.6" fill="#fff" />
      <circle cx="258" cy="100" r="2.3" fill="#fff" />
      <circle cx="849" cy="19" r="2.3" fill="#fff" />
      <circle cx="1046" cy="102" r="3.0" fill="#fff" />
      <circle cx="357" cy="21" r="3.0" fill="#fff" />
      <circle cx="554" cy="104" r="1.6" fill="#fff" />
      <circle cx="1145" cy="23" r="1.6" fill="#fff" />
      <circle cx="62" cy="106" r="2.3" fill="#fff" />
      <circle cx="653" cy="25" r="2.3" fill="#fff" />
      <circle cx="850" cy="108" r="3.0" fill="#fff" />
      <circle cx="161" cy="27" r="3.0" fill="#fff" />
      <circle cx="358" cy="110" r="1.6" fill="#fff" />
      <circle cx="949" cy="29" r="1.6" fill="#fff" />
      <circle cx="1146" cy="112" r="2.3" fill="#fff" />
      <circle cx="457" cy="31" r="2.3" fill="#fff" />
      <circle cx="654" cy="114" r="3.0" fill="#fff" />
      <circle cx="1245" cy="33" r="3.0" fill="#fff" />
      <circle cx="162" cy="116" r="1.6" fill="#fff" />
      <circle cx="753" cy="35" r="1.6" fill="#fff" />
      <circle cx="950" cy="118" r="2.3" fill="#fff" />
      <circle cx="261" cy="37" r="2.3" fill="#fff" />
      <circle cx="458" cy="120" r="3.0" fill="#fff" />
      <circle cx="1049" cy="39" r="3.0" fill="#fff" />
      <circle cx="1246" cy="122" r="1.6" fill="#fff" />
      <path d="M0 60C180 -10 330 60 500 30C700 -10 860 70 1040 20C1140 -5 1220 10 1280 30V190C1190 150 1110 230 980 200C820 160 700 250 540 210C360 165 190 260 0 200Z" fill={`url(#${id}au1)`} />
      <path d="M180 150C360 100 520 170 720 130C900 95 1080 160 1280 110V270C1120 240 980 320 800 280C620 245 420 320 180 270Z" fill={`url(#${id}au2)`} />
      <path d="M0 640L130 470L230 580L360 420L520 610L650 480L790 620L930 430L1080 600L1190 490L1280 580V800H0Z" fill="#2a6fb5" />
      <path d="M360 420L404 473L376 462L356 482L336 460L322 470ZM930 430L975 480L948 470L928 492L906 466L896 474ZM130 470L166 510L140 502L122 516L100 508Z" fill="#fff" />
      <path d="M0 700C160 640 300 660 440 700C620 640 800 650 960 705C1090 665 1200 670 1280 690V800H0Z" fill="#1a5190" />
      <rect x="25" y="718" width="10" height="22" fill="#5B2C13" />
      <path d="M30 620L59 668H1Z" fill="#14685a" />
      <path d="M30 620L42 640L34 636L27 643L18 640Z" fill="#fff" />
      <path d="M30 646L70 694H-10Z" fill="#14685a" />
      <path d="M30 646L47 667L36 662L26 669L13 667Z" fill="#fff" />
      <path d="M30 675L80 723H-20Z" fill="#14685a" />
      <path d="M30 675L51 696L37 691L25 698L9 696Z" fill="#fff" />
      <rect x="85" y="734" width="10" height="16" fill="#5B2C13" />
      <path d="M90 660L112 696H68Z" fill="#1a7a68" />
      <path d="M90 660L99 675L93 672L88 677L81 675Z" fill="#fff" />
      <path d="M90 680L120 716H60Z" fill="#1a7a68" />
      <path d="M90 680L102 695L94 692L87 697L78 695Z" fill="#fff" />
      <path d="M90 701L128 737H52Z" fill="#1a7a68" />
      <path d="M90 701L106 717L95 713L86 718L74 717Z" fill="#fff" />
      <rect x="1245" y="718" width="10" height="22" fill="#5B2C13" />
      <path d="M1250 615L1280 665H1220Z" fill="#14685a" />
      <path d="M1250 615L1263 636L1254 631L1247 639L1237 636Z" fill="#fff" />
      <path d="M1250 642L1291 692H1209Z" fill="#14685a" />
      <path d="M1250 642L1267 664L1256 659L1246 666L1233 664Z" fill="#fff" />
      <path d="M1250 672L1302 722H1198Z" fill="#14685a" />
      <path d="M1250 672L1272 694L1257 689L1245 696L1228 694Z" fill="#fff" />
      <rect x="1185" y="736" width="10" height="16" fill="#5B2C13" />
      <path d="M1190 664L1211 699H1169Z" fill="#1a7a68" />
      <path d="M1190 664L1199 679L1193 675L1188 681L1181 679Z" fill="#fff" />
      <path d="M1190 683L1219 719H1161Z" fill="#1a7a68" />
      <path d="M1190 683L1202 698L1194 695L1187 700L1178 698Z" fill="#fff" />
      <path d="M1190 704L1227 740H1153Z" fill="#1a7a68" />
      <path d="M1190 704L1206 719L1195 716L1186 721L1174 719Z" fill="#fff" />
      <path d="M0 750C160 710 320 725 460 755C640 715 820 730 960 758C1080 730 1200 735 1280 750V800H0Z" fill="#e9f4fb" />
    </svg>
  );
}

export function Collines({ proche, loin }: { proche: string; loin: string }) {
  return (
    <svg viewBox="0 0 1280 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={css.collines}>
      <path d="M0 120C160 40 330 50 480 110C640 30 830 40 960 110C1080 60 1200 60 1280 90V260H0Z" fill={loin} />
      <path d="M0 190C200 130 420 140 620 190C820 135 1060 140 1280 180V260H0Z" fill={proche} />
    </svg>
  );
}

const ILES = {
  mots: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#43A862" />
      <g fill="#6B3417">
        <path d="M52 78H60V112H52ZM96 66H106V116H96ZM142 80H150V112H142Z" />
      </g>
      <circle cx="56" cy="62" r="24" fill="#1F7A43" />
      <circle cx="101" cy="42" r="32" fill="#2C9455" />
      <circle cx="146" cy="64" r="24" fill="#1F7A43" />
      <g fill="#FFFFFF" className={css.police} fontWeight="800" fontSize="24" textAnchor="middle">
        <text x="101" y="51">
          A
        </text>
        <text x="56" y="70" fontSize="18">
          B
        </text>
        <text x="146" y="72" fontSize="18">
          C
        </text>
      </g>
    </>
  ),
  calcul: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#F2B632" />
      <rect x="52" y="78" width="46" height="34" fill="#C8401A" />
      <rect x="56" y="46" width="38" height="32" fill="#F0764B" />
      <rect x="60" y="20" width="30" height="26" fill="#C8401A" />
      <path d="M142 114V14M142 20H82M142 20H164M128 114H156" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M112 20V44" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="100" y="44" width="24" height="18" fill="#2340C8" />
      <g fill="#FFFFFF" className={css.police} fontWeight="800" textAnchor="middle">
        <text x="75" y="102" fontSize="22">
          {"7"}
        </text>
        <text x="75" y="69" fontSize="20">
          {"×"}
        </text>
        <text x="75" y="40" fontSize="18">
          {"8"}
        </text>
      </g>
    </>
  ),
  paires: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#43A862" />
      <path d="M36 58L100 18L164 58Z" fill="#C8401A" />
      <rect x="46" y="58" width="108" height="54" fill="#FFE3B0" />
      <path d="M82 112V84A18 18 0 0 1 118 84V112Z" fill="#6B3417" />
      <g fill="#2340C8">
        <rect x="54" y="68" width="18" height="18" />
        <rect x="128" y="68" width="18" height="18" />
      </g>
      <ellipse cx="38" cy="112" rx="13" ry="9" fill="#FFFFFF" />
      <circle cx="27" cy="106" r="6" fill="#141B3D" />
      <ellipse cx="166" cy="114" rx="9" ry="6" fill="#FFFFFF" />
      <circle cx="174" cy="110" r="4.5" fill="#141B3D" />
    </>
  ),
  tri: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#F2B632" />
      <path d="M44 50V112M156 50V112" stroke="#6B3417" strokeWidth="6" />
      <path d="M34 30H166L174 56H26Z" fill="#FFFFFF" />
      <path d="M34 30H60L56 56H26ZM87 30H113L114 56H86ZM140 30H166L174 56H144Z" fill="#C8401A" />
      <rect x="38" y="84" width="124" height="26" fill="#8A4A24" />
      <circle cx="60" cy="78" r="10" fill="#F0764B" />
      <circle cx="80" cy="78" r="10" fill="#F0764B" />
      <circle cx="118" cy="78" r="10" fill="#2C9455" />
      <circle cx="138" cy="78" r="10" fill="#2C9455" />
    </>
  ),
  phrase: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#43A862" />
      <path d="M30 108V74H54V108ZM146 108V74H170V108Z" fill="#C8401A" />
      <path d="M42 76C70 34 130 34 158 76" fill="none" stroke="#FFFFFF" strokeWidth="6" />
      <path d="M42 84H158" stroke="#6B3417" strokeWidth="10" />
      <path d="M66 56V82M100 44V82M134 56V82" stroke="#FFFFFF" strokeWidth="3" />
      <g>
        <rect x="54" y="94" width="26" height="16" fill="#FFC21A" />
        <rect x="87" y="94" width="26" height="16" fill="#FFFFFF" />
        <rect x="120" y="94" width="26" height="16" fill="#FFC21A" />
      </g>
    </>
  ),
  phare: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#43A862" />
      <path d="M100 28L6 6V56ZM100 28L194 6V56Z" fill="#FFE08A" opacity="0.75" />
      <path d="M84 42H116L124 114H76Z" fill="#FFFFFF" />
      <path d="M82 58H118L120 74H80ZM78 90H122L124 106H77Z" fill="#C8401A" />
      <rect x="86" y="18" width="28" height="24" fill="#FFC21A" />
      <path d="M80 18L100 2L120 18Z" fill="#16298A" />
    </>
  ),
  eau: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#A24A22" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#43A862" />
      <rect x="42" y="58" width="116" height="54" fill="#FFFFFF" />
      <path d="M34 58H166L152 40H48Z" fill="#2340C8" />
      <rect x="88" y="78" width="24" height="34" fill="#C8401A" />
      <g fill="#FFC21A">
        <rect x="52" y="70" width="22" height="18" />
        <rect x="126" y="70" width="22" height="18" />
      </g>
      <path d="M100 40V6" stroke="#FFFFFF" strokeWidth="4" />
      <path d="M102 6H132L124 16L132 26H102Z" fill="#FFC21A" />
    </>
  ),
  observatoire: (
    <>
      <path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#123F86" />
      <ellipse cx="100" cy="110" rx="82" ry="20" fill="#174F9E" />
      <path d="M60 112V70A40 40 0 0 1 140 70V112Z" fill="#123F86" />
      <path d="M104 40L150 12L158 26L112 54Z" fill="#174F9E" />
      <rect x="84" y="76" width="32" height="26" rx="4" fill="#FFC21A" />
      <path d="M90 76V68A10 10 0 0 1 110 68V76" fill="none" stroke="#FFC21A" strokeWidth="5" />
    </>
  ),
};

export function Ile({ nom }: { nom: keyof typeof ILES }) {
  return (
    <svg viewBox="0 0 200 172" aria-hidden="true" className={css.dessinIle}>
      {ILES[nom]}
    </svg>
  );
}

const SCENES: Record<IdJeu, ReactNode> = {
  mots: (
    <>
      <path d="M64 136H76V200H64Z" fill="#5B2C13" />
      <circle cx="70" cy="104" r="54" fill="#2F9E5B" />
      <circle cx="32" cy="139" r="38" fill="#2F9E5B" />
      <circle cx="108" cy="139" r="38" fill="#2F9E5B" />
      <path d="M184 200H196V250H184Z" fill="#5B2C13" />
      <circle cx="190" cy="176" r="40" fill="#247F47" />
      <circle cx="162" cy="202" r="28" fill="#247F47" />
      <circle cx="218" cy="202" r="28" fill="#247F47" />
      <path d="M1084 193H1096V245H1084Z" fill="#5B2C13" />
      <circle cx="1090" cy="168" r="42" fill="#247F47" />
      <circle cx="1061" cy="195" r="29" fill="#247F47" />
      <circle cx="1119" cy="195" r="29" fill="#247F47" />
      <path d="M1204 132H1216V200H1204Z" fill="#5B2C13" />
      <circle cx="1210" cy="97" r="58" fill="#2F9E5B" />
      <circle cx="1169" cy="135" r="41" fill="#2F9E5B" />
      <circle cx="1251" cy="135" r="41" fill="#2F9E5B" />
      <path d="M324 242H336V280H324Z" fill="#5B2C13" />
      <circle cx="330" cy="225" r="28" fill="#2C9455" />
      <circle cx="310" cy="243" r="20" fill="#2C9455" />
      <circle cx="350" cy="243" r="20" fill="#2C9455" />
      <path d="M934 249H946V285H934Z" fill="#5B2C13" />
      <circle cx="940" cy="233" r="26" fill="#2C9455" />
      <circle cx="922" cy="250" r="18" fill="#2C9455" />
      <circle cx="958" cy="250" r="18" fill="#2C9455" />
      <path d="M414 310V290H426V310Z" fill="#FFE3B0" />
      <path d="M398 292A22 20 0 0 1 442 292Z" fill="#C8401A" />
      <circle cx="412" cy="283" r="4" fill="#FFFFFF" />
      <circle cx="428" cy="285" r="4" fill="#FFFFFF" />
      <path d="M464 322V302H476V322Z" fill="#FFE3B0" />
      <path d="M448 304A22 20 0 0 1 492 304Z" fill="#C8401A" />
      <circle cx="462" cy="295" r="4" fill="#FFFFFF" />
      <circle cx="478" cy="297" r="4" fill="#FFFFFF" />
      <path d="M814 318V298H826V318Z" fill="#FFE3B0" />
      <path d="M798 300A22 20 0 0 1 842 300Z" fill="#C8401A" />
      <circle cx="812" cy="291" r="4" fill="#FFFFFF" />
      <circle cx="828" cy="293" r="4" fill="#FFFFFF" />
      <path d="M606 320V306M632 320V306" stroke="#141B3D" strokeWidth="6" />
      <ellipse cx="620" cy="292" rx="30" ry="20" fill="#FFFFFF" />
      <ellipse cx="650" cy="284" rx="11" ry="13" fill="#141B3D" />
    </>
  ),
  calcul: (
    <>
      <rect x="30" y="82" width="96" height="168" fill="#C8401A" />
      <rect x="42" y="94" width="20" height="20" fill="#FFE08A" />
      <rect x="82" y="94" width="20" height="20" fill="#FFE08A" />
      <rect x="42" y="136" width="20" height="20" fill="#FFE08A" />
      <rect x="82" y="136" width="20" height="20" fill="#FFE08A" />
      <rect x="42" y="178" width="20" height="20" fill="#FFE08A" />
      <rect x="82" y="178" width="20" height="20" fill="#FFE08A" />
      <rect x="42" y="220" width="20" height="20" fill="#FFE08A" />
      <rect x="82" y="220" width="20" height="20" fill="#FFE08A" />
      <rect x="140" y="186" width="140" height="84" fill="#F0764B" />
      <rect x="152" y="198" width="20" height="20" fill="#FFE08A" />
      <rect x="192" y="198" width="20" height="20" fill="#FFE08A" />
      <rect x="232" y="198" width="20" height="20" fill="#FFE08A" />
      <rect x="152" y="240" width="20" height="20" fill="#FFE08A" />
      <rect x="192" y="240" width="20" height="20" fill="#FFE08A" />
      <rect x="232" y="240" width="20" height="20" fill="#FFE08A" />
      <path d="M330 285V95M370 109H140M330 75L180 109M330 75V95M180 109V165" fill="none" stroke="#FFC21A" strokeWidth="7" />
      <rect x="158" y="165" width="44" height="26" fill="#C8401A" />
      <rect x="1130" y="87" width="130" height="168" fill="#C8401A" />
      <rect x="1142" y="99" width="20" height="20" fill="#FFE08A" />
      <rect x="1182" y="99" width="20" height="20" fill="#FFE08A" />
      <rect x="1222" y="99" width="20" height="20" fill="#FFE08A" />
      <rect x="1142" y="141" width="20" height="20" fill="#FFE08A" />
      <rect x="1182" y="141" width="20" height="20" fill="#FFE08A" />
      <rect x="1222" y="141" width="20" height="20" fill="#FFE08A" />
      <rect x="1142" y="183" width="20" height="20" fill="#FFE08A" />
      <rect x="1182" y="183" width="20" height="20" fill="#FFE08A" />
      <rect x="1222" y="183" width="20" height="20" fill="#FFE08A" />
      <rect x="1142" y="225" width="20" height="20" fill="#FFE08A" />
      <rect x="1182" y="225" width="20" height="20" fill="#FFE08A" />
      <rect x="1222" y="225" width="20" height="20" fill="#FFE08A" />
      <path d="M1085 280V110M1045 124H1275M1085 90L1235 124M1085 90V110M1235 124V180" fill="none" stroke="#FFC21A" strokeWidth="7" />
      <rect x="1213" y="180" width="44" height="26" fill="#C8401A" />
      <path d="M454 315V281A16 14 0 0 1 486 281V315Z" fill="#2340C8" />
      <circle cx="470" cy="259" r="13" fill="#7A4326" />
      <path d="M454 257A16 16 0 0 1 486 257L491 260H452Z" fill="#FFFFFF" />
      <path d="M514 322V288A16 14 0 0 1 546 288V322Z" fill="#FFC21A" />
      <circle cx="530" cy="266" r="13" fill="#7A4326" />
      <path d="M514 264A16 16 0 0 1 546 264L551 267H512Z" fill="#FFFFFF" />
      <path d="M784 318V284A16 14 0 0 1 816 284V318Z" fill="#2340C8" />
      <circle cx="800" cy="262" r="13" fill="#7A4326" />
      <path d="M784 260A16 16 0 0 1 816 260L821 263H782Z" fill="#FFFFFF" />
      <rect x="620" y="300" width="30" height="16" fill="#F0764B" />
      <rect x="637" y="280" width="30" height="16" fill="#F0764B" />
      <rect x="654" y="300" width="30" height="16" fill="#F0764B" />
      <rect x="671" y="280" width="30" height="16" fill="#F0764B" />
      <rect x="688" y="300" width="30" height="16" fill="#F0764B" />
      <rect x="705" y="280" width="30" height="16" fill="#F0764B" />
    </>
  ),
  paires: (
    <>
      <path d="M30 150L120 80L210 150V250H30Z" fill="#C8401A" />
      <path d="M18 156L120 72L222 156" fill="none" stroke="#FFFFFF" strokeWidth="12" />
      <rect x="88" y="180" width="64" height="70" fill="#FFFFFF" />
      <path d="M88 180L152 250M152 180L88 250" stroke="#C8401A" strokeWidth="7" />
      <path d="M240 230V280M300 230V280M360 230V280M420 230V280M228 244H432M228 264H432" stroke="#FFE3B0" strokeWidth="9" />
      <path d="M1194 144H1206V210H1194Z" fill="#5B2C13" />
      <circle cx="1200" cy="110" r="56" fill="#2F9E5B" />
      <circle cx="1161" cy="147" r="39" fill="#2F9E5B" />
      <circle cx="1239" cy="147" r="39" fill="#2F9E5B" />
      <path d="M1094 216H1106V260H1094Z" fill="#5B2C13" />
      <circle cx="1100" cy="196" r="34" fill="#2C9455" />
      <circle cx="1076" cy="218" r="24" fill="#2C9455" />
      <circle cx="1124" cy="218" r="24" fill="#2C9455" />
      <path d="M506 310V296M532 310V296" stroke="#141B3D" strokeWidth="6" />
      <ellipse cx="520" cy="282" rx="30" ry="20" fill="#FFFFFF" />
      <ellipse cx="550" cy="274" rx="11" ry="13" fill="#141B3D" />
      <path d="M606 325V311M632 325V311" stroke="#141B3D" strokeWidth="6" />
      <ellipse cx="620" cy="297" rx="30" ry="20" fill="#FFFFFF" />
      <ellipse cx="590" cy="289" rx="11" ry="13" fill="#141B3D" />
      <path d="M718 290C714 318 762 320 756 292L750 276L738 292Z" fill="#F0764B" />
      <circle cx="753" cy="274" r="10" fill="#F0764B" />
      <path d="M762 272L772 276L762 279Z" fill="#FFC21A" />
      <path d="M746 264q4 -10 8 0q5 -9 8 2" fill="#C8401A" />
      <circle cx="756" cy="272" r="2" fill="#141B3D" />
      <path d="M778 300C774 328 822 330 816 302L810 286L798 302Z" fill="#F0764B" />
      <circle cx="813" cy="284" r="10" fill="#F0764B" />
      <path d="M822 282L832 286L822 289Z" fill="#FFC21A" />
      <path d="M806 274q4 -10 8 0q5 -9 8 2" fill="#C8401A" />
      <circle cx="816" cy="282" r="2" fill="#141B3D" />
      <path d="M828 288C824 316 872 318 866 290L860 274L848 290Z" fill="#F0764B" />
      <circle cx="863" cy="272" r="10" fill="#F0764B" />
      <path d="M872 270L882 274L872 277Z" fill="#FFC21A" />
      <path d="M856 262q4 -10 8 0q5 -9 8 2" fill="#C8401A" />
      <circle cx="866" cy="270" r="2" fill="#141B3D" />
      <path d="M966 312V298M992 312V298" stroke="#141B3D" strokeWidth="6" />
      <ellipse cx="980" cy="284" rx="30" ry="20" fill="#FFFFFF" />
      <ellipse cx="950" cy="276" rx="11" ry="13" fill="#141B3D" />
    </>
  ),
  tri: (
    <>
      <rect x="35" y="239" width="10" height="31" fill="#5B2C13" />
      <path d="M40 100L81 168H-1Z" fill="#1f7a5a" />
      <path d="M40 100L57 129L46 122L36 132L23 129Z" fill="#fff" />
      <path d="M40 137L96 205H-16Z" fill="#1f7a5a" />
      <path d="M40 137L64 166L48 160L34 170L16 166Z" fill="#fff" />
      <path d="M40 178L111 246H-31Z" fill="#1f7a5a" />
      <path d="M40 178L70 207L50 200L33 210L10 207Z" fill="#fff" />
      <rect x="91" y="242" width="10" height="20" fill="#5B2C13" />
      <path d="M96 152L122 196H70Z" fill="#2c9470" />
      <path d="M96 152L107 171L100 166L93 173L85 171Z" fill="#fff" />
      <path d="M96 176L132 220H60Z" fill="#2c9470" />
      <path d="M96 176L111 195L101 190L92 197L81 195Z" fill="#fff" />
      <path d="M96 203L142 247H50Z" fill="#2c9470" />
      <path d="M96 203L115 221L102 217L91 224L77 221Z" fill="#fff" />
      <rect x="1235" y="238" width="10" height="32" fill="#5B2C13" />
      <path d="M1240 95L1282 165H1198Z" fill="#1f7a5a" />
      <path d="M1240 95L1258 125L1246 118L1236 128L1222 125Z" fill="#fff" />
      <path d="M1240 134L1298 204H1182Z" fill="#1f7a5a" />
      <path d="M1240 134L1264 163L1248 156L1234 167L1216 163Z" fill="#fff" />
      <path d="M1240 176L1314 246H1166Z" fill="#1f7a5a" />
      <path d="M1240 176L1271 205L1250 198L1233 209L1209 205Z" fill="#fff" />
      <rect x="1183" y="242" width="10" height="20" fill="#5B2C13" />
      <path d="M1188 152L1214 196H1162Z" fill="#2c9470" />
      <path d="M1188 152L1199 171L1192 166L1185 173L1177 171Z" fill="#fff" />
      <path d="M1188 176L1224 220H1152Z" fill="#2c9470" />
      <path d="M1188 176L1203 195L1193 190L1184 197L1173 195Z" fill="#fff" />
      <path d="M1188 203L1234 247H1142Z" fill="#2c9470" />
      <path d="M1188 203L1207 221L1194 217L1183 224L1169 221Z" fill="#fff" />
      <path d="M118 200V290M272 200V290" stroke="#5B2C13" strokeWidth="8" />
      <path d="M110 168H280L292 206H98Z" fill="#FFFFFF" />
      <path d="M110 168H144L137 206H98ZM178 168H212L215 206H175ZM246 168H280L292 206H253Z" fill="#C8401A" />
      <path d="M110 250H280V290H110Z" fill="#8A4A24" />
      <circle cx="132" cy="242" r="13" fill="#F0764B" />
      <circle cx="157" cy="242" r="13" fill="#FFC21A" />
      <circle cx="182" cy="242" r="13" fill="#2C9455" />
      <circle cx="207" cy="242" r="13" fill="#F0764B" />
      <circle cx="232" cy="242" r="13" fill="#FFC21A" />
      <circle cx="257" cy="242" r="13" fill="#2C9455" />
      <path d="M338 220V310M492 220V310" stroke="#5B2C13" strokeWidth="8" />
      <path d="M330 188H500L512 226H318Z" fill="#FFFFFF" />
      <path d="M330 188H364L357 226H318ZM398 188H432L435 226H395ZM466 188H500L512 226H473Z" fill="#2340C8" />
      <path d="M330 270H500V310H330Z" fill="#8A4A24" />
      <circle cx="352" cy="262" r="13" fill="#F0764B" />
      <circle cx="377" cy="262" r="13" fill="#FFC21A" />
      <circle cx="402" cy="262" r="13" fill="#2C9455" />
      <circle cx="427" cy="262" r="13" fill="#F0764B" />
      <circle cx="452" cy="262" r="13" fill="#FFC21A" />
      <circle cx="477" cy="262" r="13" fill="#2C9455" />
      <path d="M768 220V310M922 220V310" stroke="#5B2C13" strokeWidth="8" />
      <path d="M760 188H930L942 226H748Z" fill="#FFFFFF" />
      <path d="M760 188H794L787 226H748ZM828 188H862L865 226H825ZM896 188H930L942 226H903Z" fill="#2C9455" />
      <path d="M760 270H930V310H760Z" fill="#8A4A24" />
      <circle cx="782" cy="262" r="13" fill="#F0764B" />
      <circle cx="807" cy="262" r="13" fill="#FFC21A" />
      <circle cx="832" cy="262" r="13" fill="#2C9455" />
      <circle cx="857" cy="262" r="13" fill="#F0764B" />
      <circle cx="882" cy="262" r="13" fill="#FFC21A" />
      <circle cx="907" cy="262" r="13" fill="#2C9455" />
      <path d="M988 200V290M1142 200V290" stroke="#5B2C13" strokeWidth="8" />
      <path d="M980 168H1150L1162 206H968Z" fill="#FFFFFF" />
      <path d="M980 168H1014L1007 206H968ZM1048 168H1082L1085 206H1045ZM1116 168H1150L1162 206H1123Z" fill="#C8401A" />
      <path d="M980 250H1150V290H980Z" fill="#8A4A24" />
      <circle cx="1002" cy="242" r="13" fill="#F0764B" />
      <circle cx="1027" cy="242" r="13" fill="#FFC21A" />
      <circle cx="1052" cy="242" r="13" fill="#2C9455" />
      <circle cx="1077" cy="242" r="13" fill="#F0764B" />
      <circle cx="1102" cy="242" r="13" fill="#FFC21A" />
      <circle cx="1127" cy="242" r="13" fill="#2C9455" />
      <path d="M574 325V291A16 14 0 0 1 606 291V325Z" fill="#FFC21A" />
      <circle cx="590" cy="269" r="13" fill="#7A4326" />
      <path d="M574 267A16 16 0 0 1 606 267L611 270H572Z" fill="#FFFFFF" />
      <path d="M664 322V288A16 14 0 0 1 696 288V322Z" fill="#C8401A" />
      <circle cx="680" cy="266" r="13" fill="#7A4326" />
      <path d="M664 264A16 16 0 0 1 696 264L701 267H662Z" fill="#FFFFFF" />
    </>
  ),
  phrase: (
    <>
      <path d="M0 262H1280V340H0Z" fill="#2C79D6" />
      <path d="M60 300q20 -10 40 0t40 0M380 318q20 -10 40 0t40 0M700 302q20 -10 40 0t40 0M1060 320q20 -10 40 0t40 0" fill="none" stroke="#FFFFFF" strokeWidth="4" />
      <path d="M250 120H286V290H250ZM994 120H1030V290H994Z" fill="#C8401A" />
      <path d="M0 200C90 190 200 170 268 124C420 250 860 250 1012 124C1080 170 1190 190 1280 200" fill="none" stroke="#FFFFFF" strokeWidth="7" />
      <path d="M90 188V228M170 168V228M340 166V228M420 196V228M500 212V228M780 212V228M860 196V228M940 166V228M1110 168V228M1190 188V228" stroke="#FFFFFF" strokeWidth="4" />
      <path d="M0 226H1280V244H0Z" fill="#5B2C13" />
      <path d="M560 290H720L696 322H584Z" fill="#FFC21A" />
      <path d="M640 288V248L690 284Z" fill="#FFFFFF" />
    </>
  ),
  phare: (
    <>
      <path d="M0 230H1280V340H0Z" fill="#174F9E" />
      <path d="M1110 60L560 0V110Z" fill="#FFE08A" opacity="0.28" />
      <path d="M990 270C1020 220 1210 220 1250 270Z" fill="#A24A22" />
      <path d="M1088 84H1140L1156 244H1072Z" fill="#FFFFFF" />
      <path d="M1085 112H1143L1147 144H1081ZM1078 180H1150L1154 212H1075Z" fill="#C8401A" />
      <rect x="1092" y="42" width="44" height="42" fill="#FFC21A" />
      <path d="M1080 42L1114 14L1148 42Z" fill="#C8401A" />
      <path d="M150 262H330L300 300H180Z" fill="#C8401A" />
      <path d="M236 258V150L310 250ZM226 258V170L172 250Z" fill="#FFFFFF" />
      <path d="M420 290q20 -10 40 0t40 0M640 310q20 -10 40 0t40 0M60 318q20 -10 40 0t40 0M860 286q20 -10 40 0t40 0" fill="none" stroke="#FFFFFF" strokeWidth="4" />
      <circle cx="60" cy="40" r="3" fill="#FFE08A" />
      <circle cx="150" cy="90" r="3" fill="#FFE08A" />
      <circle cx="250" cy="30" r="3" fill="#FFE08A" />
      <circle cx="360" cy="80" r="3" fill="#FFE08A" />
      <circle cx="470" cy="20" r="3" fill="#FFE08A" />
      <circle cx="1200" cy="20" r="3" fill="#FFE08A" />
      <circle cx="1250" cy="90" r="3" fill="#FFE08A" />
    </>
  ),
  eau: (
    <>
      <path d="M0 290L150 90L300 290Z" fill="#7FA9DC" />
      <path d="M150 90L198 154L168 142L150 162L130 140L104 152Z" fill="#FFFFFF" />
      <path d="M980 290L1130 70L1280 290Z" fill="#7FA9DC" />
      <path d="M1130 70L1180 144L1150 130L1130 154L1108 130L1080 144Z" fill="#FFFFFF" />
      <path d="M0 280H1280V340H0Z" fill="#43A862" />
      <path d="M180 280C320 300 420 296 520 312C700 336 820 296 1100 340H420C300 326 220 306 180 280Z" fill="#7CD0F2" />
      <path d="M330 130C324 104 352 90 372 102C386 72 436 76 442 106C470 102 480 122 474 130Z" fill="#FFFFFF" />
      <path d="M800 110C794 84 822 70 842 82C856 52 906 56 912 86C940 82 950 102 944 110Z" fill="#FFFFFF" />
      <path d="M360 150l-8 22M400 150l-8 22M440 150l-8 22M830 130l-8 22M870 130l-8 22M910 130l-8 22" stroke="#7CD0F2" strokeWidth="6" strokeLinecap="round" />
      <path d="M714 264H726V300H714Z" fill="#5B2C13" />
      <circle cx="720" cy="248" r="26" fill="#2C9455" />
      <circle cx="702" cy="265" r="18" fill="#2C9455" />
      <circle cx="738" cy="265" r="18" fill="#2C9455" />
      <path d="M294 276H306V310H294Z" fill="#5B2C13" />
      <circle cx="300" cy="262" r="24" fill="#2C9455" />
      <circle cx="283" cy="277" r="17" fill="#2C9455" />
      <circle cx="317" cy="277" r="17" fill="#2C9455" />
    </>
  ),
};

export function SceneJeu({ jeu }: { jeu: IdJeu }) {
  return (
    <svg viewBox="0 0 1280 340" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={css.scene}>
      {SCENES[jeu]}
    </svg>
  );
}

export function MaisonAgrandie({ etiquette }: { etiquette: string }) {
  return (
    <svg viewBox="0 0 220 110" width="220" height="110" role="img" aria-label={etiquette}>
      <rect x="40" y="52" width="140" height="52" fill="#F0764B" />
      <path d="M28 54L110 6L192 54Z" fill="#FFC21A" />
      <rect x="98" y="70" width="24" height="34" fill="#16298A" />
      <rect x="56" y="66" width="24" height="20" fill="#2340C8" />
      <rect x="140" y="66" width="24" height="20" fill="#2340C8" />
      <path d="M10 104H210" stroke="#43A862" strokeWidth="8" strokeLinecap="round" />
    </svg>
  );
}

export function PortraitJoueur({ etiquette }: { etiquette: string }) {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label={etiquette} className={css.portrait}>
      <circle cx="28" cy="28" r="28" fill="#FFC21A" />
      <path d="M10 50C12 38 20 36 28 36S44 38 46 50A28 28 0 0 1 10 50Z" fill="#C8401A" />
      <circle cx="28" cy="25" r="11" fill="#7A4326" />
      <path d="M14 22A14 13 0 0 1 42 22L46 24H12Z" fill="#FFFFFF" />
      <circle cx="24" cy="27" r="1.6" fill="#141B3D" />
      <circle cx="32" cy="27" r="1.6" fill="#141B3D" />
      <path d="M24 31q4 3 8 0" stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Brique() {
  return (
    <svg width="24" height="18" viewBox="0 0 24 18" aria-hidden="true">
      <path d="M0 0H11V8H0ZM13 0H24V8H13ZM5 10H19V18H5Z" fill="#F0764B" />
    </svg>
  );
}
