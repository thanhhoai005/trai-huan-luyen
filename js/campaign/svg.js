/**
 * Bộ tranh minh họa SVG nhẹ cho Chương 1 "Tiếng gõ đầu tiên" (Gò Tháp – Đồng Tháp Mười).
 * Bảng màu chuẩn: xanh tràm #2F4A2F, vàng đèn dầu #E9B44C, nâu giấy #D9C8A0, giấy cũ #E8DCC0, đỏ cờ #B3202A.
 */

export function renderOilLampSvg(level = 3, maxLevel = 4, isLit = false) {
  const safeLevel = Math.max(0, Math.min(maxLevel, level));
  const flameScale = safeLevel === 0 ? 0 : 0.45 + (safeLevel / Math.max(1, maxLevel)) * 0.65;
  const glowOpacity = safeLevel === 0 ? 0.12 : isLit ? 0.95 : 0.25 + safeLevel * 0.14;
  const glowColor = safeLevel === 0 ? '#B3202A' : isLit ? '#F2C230' : '#E9B44C';

  return `
    <svg class="ddk-lamp-svg" viewBox="0 0 64 80" width="44" height="54" aria-hidden="true">
      <circle cx="32" cy="30" r="${isLit ? 26 : 19}" fill="${glowColor}" opacity="${glowOpacity.toFixed(2)}"/>
      <path d="M22 46 C20 34, 24 20, 32 14 C40 20, 44 34, 42 46 Z" fill="rgba(232,220,192,0.22)" stroke="#D9C8A0" stroke-width="2"/>
      ${
        safeLevel > 0
          ? `<g transform="translate(32 41) scale(${flameScale.toFixed(2)}) translate(-32 -41)">
               <path d="M32 22 C37 30, 38 37, 32 42 C26 37, 27 30, 32 22 Z" fill="${isLit ? '#FFF4B8' : '#E9B44C'}"/>
               <path d="M32 28 C34.5 33, 35 37, 32 40 C29 37, 29.5 33, 32 28 Z" fill="#FFFDF2"/>
             </g>`
          : `<circle cx="32" cy="40" r="3" fill="#B3202A"/>`
      }
      <rect x="24" y="46" width="16" height="5" rx="2" fill="#8C6D3F"/>
      <path d="M18 68 C18 56, 23 51, 32 51 C41 51, 46 56, 46 68 Z" fill="#2F4A2F" stroke="#D9C8A0" stroke-width="2"/>
      <rect x="14" y="68" width="36" height="5" rx="2" fill="#2B2118"/>
    </svg>
  `;
}

export function renderPortraitSvg(whoId) {
  if (whoId === 'thay_sau') {
    return `
      <svg class="ddk-portrait-svg" viewBox="0 0 56 56" width="48" height="48" aria-hidden="true">
        <rect width="56" height="56" rx="8" fill="#2F4A2F"/>
        <circle cx="28" cy="22" r="10" fill="#E8DCC0"/>
        <path d="M18 19 C20 11, 36 11, 38 19 C35 16, 21 16, 18 19 Z" fill="#6E6A63"/>
        <path d="M13 52 C14 38, 42 38, 43 52 Z" fill="#4B5A32"/>
        <line x1="24" y1="22" x2="26" y2="22" stroke="#2B2118" stroke-width="2" stroke-linecap="round"/>
        <line x1="30" y1="22" x2="32" y2="22" stroke="#2B2118" stroke-width="2" stroke-linecap="round"/>
        <path d="M24 27 Q28 29 32 27" fill="none" stroke="#2B2118" stroke-width="1.6"/>
      </svg>
    `;
  }
  if (whoId === 'ut_lua') {
    return `
      <svg class="ddk-portrait-svg" viewBox="0 0 56 56" width="48" height="48" aria-hidden="true">
        <rect width="56" height="56" rx="8" fill="#3B5B3B"/>
        <path d="M14 28 C14 14, 42 14, 42 28 L44 38 L12 38 Z" fill="#2B2118"/>
        <circle cx="28" cy="23" r="9.5" fill="#F2E4C8"/>
        <path d="M15 52 C16 39, 40 39, 41 52 Z" fill="#2B2118"/>
        <path d="M21 38 L35 38 L31 44 L25 44 Z" fill="#D9C8A0"/>
        <circle cx="25" cy="23" r="1.4" fill="#2B2118"/>
        <circle cx="31" cy="23" r="1.4" fill="#2B2118"/>
        <path d="M25 27 Q28 30 31 27" fill="none" stroke="#B3202A" stroke-width="1.6"/>
      </svg>
    `;
  }
  // anh_ca
  return `
    <svg class="ddk-portrait-svg" viewBox="0 0 56 56" width="48" height="48" aria-hidden="true">
      <rect width="56" height="56" rx="8" fill="#243827"/>
      <ellipse cx="28" cy="14" rx="13" ry="5" fill="#4B5A32" stroke="#D9C8A0" stroke-width="1.2"/>
      <circle cx="28" cy="24" r="9.5" fill="#E8DCC0"/>
      <path d="M13 52 C14 38, 42 38, 43 52 Z" fill="#3D4C29"/>
      <line x1="23" y1="23" x2="26" y2="23" stroke="#2B2118" stroke-width="2"/>
      <line x1="30" y1="23" x2="33" y2="23" stroke="#2B2118" stroke-width="2"/>
      <line x1="25" y1="28" x2="31" y2="28" stroke="#2B2118" stroke-width="1.8"/>
    </svg>
  `;
}

export function renderStampSvg(text = 'Báo vụ hạng Ba') {
  return `
    <svg class="ddk-stamp-svg" viewBox="0 0 180 76" width="160" height="68" role="img" aria-label="Con dấu đỏ ${text}">
      <rect x="4" y="4" width="172" height="68" rx="8" fill="none" stroke="#B3202A" stroke-width="4" stroke-dasharray="10 3"/>
      <rect x="11" y="11" width="158" height="54" rx="5" fill="none" stroke="#B3202A" stroke-width="1.8"/>
      <text x="90" y="34" text-anchor="middle" fill="#B3202A" font-size="11" font-weight="800" letter-spacing="1.5">ĐIỆN ĐÀI KHÔNG NGỦ</text>
      <text x="90" y="54" text-anchor="middle" fill="#B3202A" font-size="16" font-weight="900">${text.toUpperCase()}</text>
    </svg>
  `;
}

/**
 * Vẽ nền cảnh SVG theo mã `bg` trong chapter1.json.
 * Hỗ trợ điểm chạm tùy chọn: nhánh sậy (S1) và mảnh giấy dưới bàn tre (S2–S7).
 */
export function renderSceneSvg(bgId, options = {}) {
  const { showHotspot = false, showScrap = false, scrapUnlocked = false, lampLit = false, lampLevel = 3 } = options;

  if (bgId === 'bung_bien_sang_suong') {
    return `
      <svg class="ddk-scene-svg" viewBox="0 0 640 260" role="img" aria-label="Cảnh vùng bưng biền sáng sương">
        <defs>
          <linearGradient id="skyS1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#22372A"/>
            <stop offset="55%" stop-color="#3F5D46"/>
            <stop offset="100%" stop-color="#D9C8A0"/>
          </linearGradient>
        </defs>
        <rect width="640" height="260" fill="url(#skyS1)"/>
        <ellipse cx="480" cy="70" rx="140" ry="26" fill="#E8DCC0" opacity="0.22"/>
        <ellipse cx="210" cy="95" rx="180" ry="22" fill="#E8DCC0" opacity="0.16"/>
        <!-- Rặng tràm xa -->
        <path d="M0 155 Q70 115 140 148 Q220 105 310 145 Q410 110 510 142 Q580 120 640 150 L640 260 L0 260 Z" fill="#2F4A2F"/>
        <!-- Lán mái lá thấp thoáng -->
        <polygon points="468,125 512,102 556,125" fill="#5D4932"/>
        <rect x="478" y="125" width="68" height="28" fill="#3B2E20"/>
        <circle cx="512" cy="138" r="${lampLit ? 9 : 5}" fill="#E9B44C" opacity="${lampLit ? 0.95 : 0.65}"/>
        <!-- Vòng sóng tín hiệu từ lán -->
        <circle cx="512" cy="128" r="22" fill="none" stroke="#E9B44C" stroke-width="1.5" opacity="0.45"/>
        <circle cx="512" cy="128" r="38" fill="none" stroke="#E9B44C" stroke-width="1.2" opacity="0.25"/>
        <!-- Kênh nước & cầu khỉ -->
        <path d="M0 185 Q180 175 340 198 T640 190 L640 260 L0 260 Z" fill="#1F3B36"/>
        <line x1="150" y1="215" x2="370" y2="178" stroke="#8C6D3F" stroke-width="6" stroke-linecap="round"/>
        <line x1="170" y1="196" x2="350" y2="164" stroke="#B69460" stroke-width="2.5"/>
        <line x1="210" y1="205" x2="210" y2="236" stroke="#6E5230" stroke-width="4"/>
        <line x1="310" y1="188" x2="310" y2="228" stroke="#6E5230" stroke-width="4"/>
        <!-- Cỏ sậy tiền cảnh -->
        <path d="M40 260 Q50 200 70 165 M55 260 Q68 205 88 175 M580 260 Q570 205 555 170" stroke="#192D1E" stroke-width="4" fill="none"/>
        ${
          showHotspot
            ? `<g class="ddk-svg-hotspot" data-hotspot="dau_di_duong" tabindex="0" role="button" aria-label="Chạm vào nhánh sậy buộc ở ngã ba">
                 <circle cx="118" cy="210" r="24" fill="#E9B44C" opacity="0.26"/>
                 <path d="M106 236 Q116 206 126 186 M112 212 L134 204" stroke="#F2C230" stroke-width="4" stroke-linecap="round" fill="none"/>
                 <circle cx="118" cy="210" r="6" fill="#F2C230"/>
               </g>`
            : ''
        }
      </svg>
    `;
  }

  if (bgId === 'lan_dem_mua' || bgId === 'ban_may_dem_mua') {
    const isBoss = bgId === 'ban_may_dem_mua';
    return `
      <svg class="ddk-scene-svg" viewBox="0 0 640 260" role="img" aria-label="Cảnh lán đêm mưa bên bàn máy điện báo">
        <rect width="640" height="260" fill="${isBoss ? '#0E1714' : '#13201A'}"/>
        <!-- Mái lá & mưa -->
        <line x1="70" y1="15" x2="55" y2="75" stroke="#7FA39A" stroke-width="1.5" opacity="0.45"/>
        <line x1="160" y1="22" x2="145" y2="92" stroke="#7FA39A" stroke-width="1.5" opacity="0.4"/>
        <line x1="490" y1="18" x2="475" y2="88" stroke="#7FA39A" stroke-width="1.5" opacity="0.45"/>
        <line x1="565" y1="25" x2="548" y2="95" stroke="#7FA39A" stroke-width="1.5" opacity="0.4"/>
        <!-- Tán lá chuối góc trái -->
        <path d="M0 110 Q75 88 145 128 Q80 138 0 132 Z" fill="#2F4A2F"/>
        <!-- Bàn tre & bộ phím ma-níp -->
        <rect x="85" y="172" width="470" height="16" rx="4" fill="#6E5230"/>
        <rect x="120" y="188" width="14" height="72" fill="#4E381F"/>
        <rect x="506" y="188" width="14" height="72" fill="#4E381F"/>
        <!-- Ma-níp điện báo -->
        <rect x="268" y="156" width="104" height="16" rx="3" fill="#2B2118" stroke="#8C6D3F" stroke-width="2"/>
        <line x1="290" y1="154" x2="352" y2="148" stroke="#D9C8A0" stroke-width="5" stroke-linecap="round"/>
        <circle cx="354" cy="146" r="8" fill="${lampLit ? '#F2C230' : '#B3202A'}"/>
        <!-- Đèn dầu trên bàn -->
        <circle cx="445" cy="130" r="${lampLit ? 64 : 38}" fill="${lampLevel === 0 ? '#B3202A' : '#E9B44C'}" opacity="${lampLevel === 0 ? 0.16 : lampLit ? 0.42 : 0.22}"/>
        <rect x="434" y="148" width="22" height="24" rx="4" fill="#2F4A2F" stroke="#D9C8A0" stroke-width="1.5"/>
        <path d="M445 122 C451 132, 451 140, 445 145 C439 140, 439 132, 445 122 Z" fill="${lampLevel > 0 ? '#F2C230' : '#B3202A'}"/>
        ${
          showScrap
            ? `<g class="ddk-svg-hotspot" data-scrap="trang_giay" tabindex="0" role="button" aria-label="Mảnh giấy dưới bàn tre">
                 <rect x="195" y="218" width="48" height="24" rx="3" transform="rotate(-7 219 230)" fill="#E8DCC0" stroke="${scrapUnlocked ? '#F2C230' : '#8C6D3F'}" stroke-width="2"/>
                 <text x="219" y="234" text-anchor="middle" fill="#2B2118" font-size="10" font-weight="800">−− ·− −</text>
               </g>`
            : ''
        }
      </svg>
    `;
  }

  // Các cảnh ban ngày / sáng / chiều (lan_tram_ban_ngay, hien_lan_sang, lan_chieu_muon, lan_rang_dong)
  const skyTop =
    bgId === 'lan_rang_dong'
      ? '#C88D48'
      : bgId === 'lan_chieu_muon'
        ? '#39464E'
        : bgId === 'hien_lan_sang'
          ? '#4E7554'
          : '#2F4A2F';
  const skyBot = bgId === 'lan_rang_dong' ? '#F2E4C8' : '#D9C8A0';

  return `
    <svg class="ddk-scene-svg" viewBox="0 0 640 260" role="img" aria-label="Cảnh trong lán tràm báo vụ">
      <defs>
        <linearGradient id="skyDay" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${skyTop}"/>
          <stop offset="100%" stop-color="${skyBot}"/>
        </linearGradient>
      </defs>
      <rect width="640" height="260" fill="url(#skyDay)"/>
      <!-- Mái lá lán -->
      <polygon points="0,0 640,0 640,42 0,58" fill="#3B2E20"/>
      <!-- Bàn tre & cuốn sổ bọc vải -->
      <rect x="85" y="172" width="470" height="16" rx="4" fill="#8C6D3F"/>
      <rect x="120" y="188" width="14" height="72" fill="#5D4932"/>
      <rect x="506" y="188" width="14" height="72" fill="#5D4932"/>
      <!-- Cuốn sổ bọc vải -->
      <rect x="160" y="152" width="64" height="20" rx="3" fill="#4B5A32" stroke="#2B2118" stroke-width="2"/>
      <!-- Bộ phím ma-níp -->
      <rect x="278" y="156" width="104" height="16" rx="3" fill="#2B2118" stroke="#D9C8A0" stroke-width="1.5"/>
      <line x1="298" y1="154" x2="360" y2="148" stroke="#E8DCC0" stroke-width="5" stroke-linecap="round"/>
      <circle cx="362" cy="146" r="8" fill="${lampLit ? '#F2C230' : '#B3202A'}"/>
      <!-- Đèn dầu -->
      <circle cx="455" cy="132" r="${lampLit ? 48 : 28}" fill="#E9B44C" opacity="${lampLit ? 0.52 : 0.25}"/>
      <rect x="444" y="148" width="22" height="24" rx="4" fill="#2F4A2F" stroke="#D9C8A0" stroke-width="1.5"/>
      <path d="M455 124 C460 133, 460 140, 455 145 C450 140, 450 133, 455 124 Z" fill="#F2C230"/>
      ${
        showScrap
          ? `<g class="ddk-svg-hotspot" data-scrap="trang_giay" tabindex="0" role="button" aria-label="Mảnh giấy dưới bàn tre">
               <rect x="195" y="218" width="48" height="24" rx="3" transform="rotate(-7 219 230)" fill="#E8DCC0" stroke="${scrapUnlocked ? '#B3202A' : '#5D4932'}" stroke-width="2"/>
               <text x="219" y="234" text-anchor="middle" fill="#2B2118" font-size="10" font-weight="800">−− ·− −</text>
             </g>`
          : ''
      }
    </svg>
  `;
}
