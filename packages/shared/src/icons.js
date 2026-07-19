/**
 * icons.js —— 手绘墨线 SVG 插画库（ES module，迁移自 Phase 1 并扩展）
 *
 * 统一 viewBox 0 0 64 64，stroke=currentColor，round 线帽
 * 菜品插画在原有剪影基础上加了盘缘、蒸汽、点缀线，细节页更像「手绘菜单画」
 *
 * 用法：
 *   import { renderIcon, ICONS, ICON_KEYS } from '@rustylake/shared/icons';
 *   renderIcon('deer', 128, '鹿先生', { variant: 'illustration' })
 */

export const ICONS = {
  /* ---------- 五位客人 / 招牌菜 ---------- */
  deer:
    /* 盘缘 */
    '<ellipse cx="32" cy="52" rx="22" ry="5" opacity="0.35"/>' +
    /* 角 */
    '<path d="M24 26 L20 10 M20 16 L13 12 M22 21 L16 20 M21 17 L25 13"/>' +
    '<path d="M40 26 L44 10 M44 16 L51 12 M42 21 L48 20 M43 17 L39 13"/>' +
    /* 头 */
    '<path d="M24 26 C19 34, 21 46, 32 48 C43 46, 45 34, 40 26"/>' +
    '<path d="M24 26 C21 25, 19 26, 19 28"/>' +
    '<path d="M40 26 C43 25, 45 26, 45 28"/>' +
    '<circle cx="27" cy="34" r="1.3" fill="currentColor" stroke="none"/>' +
    '<circle cx="37" cy="34" r="1.3" fill="currentColor" stroke="none"/>' +
    '<path d="M30 42 C31 43, 33 43, 34 42"/>' +
    /* 颈下装饰 / 蒸汽 */
    '<path d="M28 14 C27 11, 29 9, 28 6 M36 14 C35 11, 37 9, 36 6" opacity="0.5"/>',

  boar:
    '<ellipse cx="32" cy="52" rx="22" ry="5" opacity="0.35"/>' +
    '<path d="M10 32 C10 23, 22 19, 33 20 C45 21, 53 27, 52 35 C51 41, 44 45, 35 44 C24 43, 10 41, 10 32 Z"/>' +
    '<ellipse cx="20" cy="34" rx="6" ry="4.5"/>' +
    '<path d="M14 33 L14 35 M18 33 L18 35"/>' +
    '<path d="M25 38 C27 42, 29 42, 30 39"/>' +
    '<circle cx="41" cy="30" r="1.3" fill="currentColor" stroke="none"/>' +
    '<path d="M44 22 L47 17 M49 24 L53 20"/>' +
    '<path d="M50 30 L56 28"/>' +
    '<path d="M28 26 C32 24, 36 26, 40 25" opacity="0.55"/>' +
    /* 蹄影 */
    '<path d="M22 44 L22 49 M38 44 L38 49" opacity="0.5"/>',

  pigeon:
    '<ellipse cx="32" cy="52" rx="20" ry="4.5" opacity="0.35"/>' +
    '<path d="M8 38 C16 25, 32 23, 40 29 C47 33, 49 41, 44 45 C35 49, 16 49, 8 38 Z"/>' +
    '<path d="M40 29 C45 25, 50 25, 52 28 C53 31, 50 34, 46 34"/>' +
    '<path d="M52 29 L58 27 L53 31"/>' +
    '<circle cx="47" cy="29" r="1" fill="currentColor" stroke="none"/>' +
    '<path d="M26 47 L26 55 M34 47 L34 55"/>' +
    '<path d="M18 35 C26 38, 36 38, 40 34"/>' +
    '<path d="M12 38 C10 36, 8 37, 6 36"/>' +
    /* 羽毛纹理 */
    '<path d="M20 40 C24 42, 28 41, 32 42 M24 44 C28 45, 32 44, 36 45" opacity="0.45"/>',

  rabbit:
    '<ellipse cx="32" cy="52" rx="18" ry="4" opacity="0.35"/>' +
    '<path d="M24 24 C21 13, 23 5, 26 5 C29 5, 29 15, 27 23"/>' +
    '<path d="M38 24 C41 13, 39 5, 36 5 C33 5, 33 15, 35 23"/>' +
    '<path d="M24 24 C19 32, 21 41, 31 43 C41 41, 43 32, 38 24"/>' +
    '<circle cx="27" cy="31" r="1.4" fill="currentColor" stroke="none"/>' +
    '<circle cx="36" cy="31" r="1.4" fill="currentColor" stroke="none"/>' +
    '<path d="M31 37 L31 38 M29 36 L29 38 M33 36 L33 38"/>' +
    /* 内耳线 */
    '<path d="M25 14 C25 10, 26 8, 26 8 M37 14 C37 10, 36 8, 36 8" opacity="0.45"/>' +
    '<path d="M22 40 C20 44, 22 48, 24 48 M40 40 C42 44, 40 48, 38 48" opacity="0.4"/>',

  pheasant:
    '<ellipse cx="32" cy="54" rx="20" ry="4" opacity="0.35"/>' +
    '<path d="M14 36 C20 28, 30 27, 36 33 C41 38, 39 45, 30 45 C23 45, 14 44, 14 36 Z"/>' +
    '<path d="M36 33 C40 27, 43 23, 45 21"/>' +
    '<path d="M45 21 C47 19, 50 19, 50 22 C50 24, 47 25, 45 24"/>' +
    '<path d="M14 35 L3 28 M15 38 L1 35 M16 41 L3 45"/>' +
    '<circle cx="46" cy="21" r="1" fill="currentColor" stroke="none"/>' +
    '<path d="M26 45 L26 54 M32 45 L32 54"/>' +
    /* 冠羽 */
    '<path d="M45 21 L43 15 M47 20 L48 14" opacity="0.7"/>' +
    '<path d="M22 38 C26 36, 30 38, 34 36" opacity="0.45"/>',

  /* ---------- 前菜 ---------- */
  fish:
    '<ellipse cx="32" cy="52" rx="22" ry="5" opacity="0.3"/>' +
    '<path d="M8 32 C16 22, 36 22, 46 32 C36 42, 16 42, 8 32 Z"/>' +
    '<path d="M46 32 L58 23 M58 23 L56 41 L46 32"/>' +
    '<circle cx="18" cy="30" r="1.3" fill="currentColor" stroke="none"/>' +
    '<path d="M24 25 C21 30, 21 34, 24 39"/>' +
    '<path d="M30 28 L34 28 M37 32 L41 32 M30 36 L34 36"/>' +
    /* 柠檬片点缀 */
    '<circle cx="14" cy="44" r="4" opacity="0.55"/>' +
    '<path d="M12 44 L16 44 M14 42 L14 46" opacity="0.55"/>',

  cod:
    '<ellipse cx="32" cy="52" rx="20" ry="4.5" opacity="0.3"/>' +
    '<path d="M10 30 C18 24, 34 24, 42 30 C34 38, 18 38, 10 30 Z"/>' +
    '<path d="M42 30 L52 24 M42 30 L52 36"/>' +
    '<circle cx="18" cy="29" r="1.2" fill="currentColor" stroke="none"/>' +
    '<path d="M24 27 L40 27 M24 33 L40 33"/>' +
    '<path d="M14 30 C12 28, 12 32, 14 30"/>' +
    '<path d="M28 42 C32 44, 36 42, 40 44" opacity="0.4"/>',

  egg:
    '<ellipse cx="32" cy="52" rx="18" ry="4" opacity="0.3"/>' +
    /* 蛋托 */
    '<path d="M18 40 C18 48, 46 48, 46 40" opacity="0.5"/>' +
    '<path d="M22 18 C22 11, 42 11, 42 18 C42 25, 39 29, 32 29 C25 29, 22 25, 22 18 Z"/>' +
    '<path d="M18 29 L46 29 L44 47 C44 51, 39 53, 32 53 C25 53, 20 51, 20 47 Z"/>' +
    '<path d="M24 53 L40 53"/>' +
    /* 蛋黄裂纹感 */
    '<path d="M28 36 C30 34, 34 34, 36 37" opacity="0.45"/>' +
    '<path d="M26 20 C28 18, 36 18, 38 20" opacity="0.35"/>',

  tart:
    '<ellipse cx="32" cy="54" rx="22" ry="4" opacity="0.3"/>' +
    '<path d="M8 42 L56 42 L51 33 L13 33 Z"/>' +
    '<path d="M13 33 C17 29, 21 35, 25 31 C29 27, 33 35, 37 31 C41 27, 45 35, 49 31 L51 33"/>' +
    '<path d="M14 50 L50 50"/>' +
    '<path d="M22 25 C20 21, 24 19, 22 15 M32 23 C30 19, 34 17, 32 13 M42 25 C40 21, 44 19, 42 15"/>' +
    /* 塔底层 */
    '<path d="M16 42 L16 50 M48 42 L48 50" opacity="0.5"/>' +
    '<path d="M20 36 C24 34, 28 38, 32 35 C36 32, 40 36, 44 34" opacity="0.4"/>',

  honey:
    '<ellipse cx="32" cy="56" rx="16" ry="3.5" opacity="0.3"/>' +
    '<path d="M18 27 L46 27 L46 49 C46 53, 42 55, 32 55 C22 55, 18 53, 18 49 Z"/>' +
    '<path d="M15 22 L49 22 L49 27 L15 27 Z"/>' +
    '<path d="M32 22 L32 6 M27 13 L37 13 M27 17 L37 17"/>' +
    '<path d="M40 27 C41 33, 43 35, 45 32"/>' +
    /* 蜂蜜滴 */
    '<path d="M28 34 C28 38, 30 40, 30 42 M36 36 C36 40, 34 42, 34 44" opacity="0.55"/>' +
    '<path d="M22 30 L42 30" opacity="0.35"/>',

  /* ---------- 主菜 ---------- */
  steak:
    '<ellipse cx="32" cy="54" rx="22" ry="4.5" opacity="0.3"/>' +
    '<path d="M16 24 C9 29, 9 41, 18 47 C29 53, 49 51, 55 42 C59 35, 54 27, 46 24 C36 20, 22 20, 16 24 Z"/>' +
    '<path d="M46 24 C51 17, 58 18, 57 25 C56 29, 51 30, 47 27"/>' +
    '<path d="M22 32 C27 30, 31 34, 36 31 M28 41 C33 39, 37 43, 42 40"/>' +
    /* 烤痕 / 盘饰 */
    '<path d="M24 36 C28 38, 32 36, 36 38" opacity="0.4"/>' +
    '<path d="M18 48 L22 50 M42 50 L46 48" opacity="0.35"/>',

  lamb:
    '<ellipse cx="32" cy="56" rx="18" ry="3.5" opacity="0.3"/>' +
    '<path d="M12 18 L12 50"/>' +
    '<circle cx="12" cy="15" r="3"/>' +
    '<path d="M12 26 C12 23, 17 21, 25 23 C41 27, 51 35, 49 45 C47 51, 36 51, 24 47 C16 43, 12 41, 12 37"/>' +
    '<path d="M49 45 L53 53"/>' +
    '<circle cx="54" cy="55" r="3"/>' +
    /* 骨节与香草 */
    '<path d="M20 30 C24 28, 28 32, 32 30 C36 28, 40 32, 44 30" opacity="0.4"/>' +
    '<path d="M48 38 C50 34, 52 36, 54 32" opacity="0.45"/>',

  pasta:
    '<ellipse cx="32" cy="56" rx="22" ry="4" opacity="0.3"/>' +
    '<path d="M8 33 L56 33 C54 49, 42 55, 32 55 C22 55, 10 49, 8 33 Z"/>' +
    '<path d="M18 33 C22 26, 31 26, 32 31 C33 35, 29 37, 26 34 C24 32, 28 30, 30 33"/>' +
    '<path d="M35 33 C41 28, 47 31, 47 35"/>' +
    '<path d="M51 28 L56 19 M53 22 L57 20 M55 25 L59 22"/>' +
    /* 面条卷 */
    '<path d="M20 40 C24 38, 28 42, 32 39 C36 36, 40 40, 44 38" opacity="0.45"/>' +
    '<path d="M16 36 C20 40, 24 36, 28 40" opacity="0.35"/>',

  /* ---------- 甜点 ---------- */
  lava:
    '<ellipse cx="32" cy="56" rx="18" ry="3.5" opacity="0.3"/>' +
    '<path d="M13 42 C13 22, 51 22, 51 42 Z"/>' +
    '<path d="M8 42 L56 42"/>' +
    '<path d="M27 42 C27 48, 29 52, 29 54 M37 42 C37 48, 35 52, 35 54"/>' +
    '<circle cx="32" cy="28" r="2.2"/>' +
    /* 熔岩流 */
    '<path d="M28 30 C26 34, 28 38, 30 40 M36 30 C38 34, 36 38, 34 40" opacity="0.55"/>' +
    '<path d="M20 42 C24 38, 28 42, 32 38 C36 34, 40 40, 44 38" opacity="0.35"/>',

  creme:
    '<ellipse cx="32" cy="58" rx="16" ry="3" opacity="0.3"/>' +
    '<path d="M16 29 L48 29 L46 50 C46 54, 42 56, 32 56 C22 56, 18 54, 18 50 Z"/>' +
    '<path d="M13 29 L51 29"/>' +
    '<path d="M18 29 C22 25, 26 29, 32 27 C38 25, 42 29, 46 29"/>' +
    '<path d="M32 23 C30 18, 34 16, 32 11"/>' +
    /* 焦糖纹 */
    '<path d="M22 38 C26 36, 30 40, 34 37 C38 34, 42 38, 44 36" opacity="0.4"/>' +
    '<path d="M24 44 C28 42, 32 46, 36 43" opacity="0.35"/>',

  tiramisu:
    '<ellipse cx="32" cy="56" rx="20" ry="3.5" opacity="0.3"/>' +
    '<path d="M12 19 L48 19 L52 50 L8 50 Z"/>' +
    '<path d="M14 27 L50 27 M13 35 L51 35 M11 43 L53 43"/>' +
    '<path d="M18 15 L20 10 M28 13 L30 8 M38 15 L40 10 M46 13 L48 9"/>' +
    /* 可可粉点 */
    '<circle cx="20" cy="31" r="0.9" fill="currentColor" stroke="none" opacity="0.5"/>' +
    '<circle cx="32" cy="39" r="0.9" fill="currentColor" stroke="none" opacity="0.5"/>' +
    '<circle cx="44" cy="31" r="0.9" fill="currentColor" stroke="none" opacity="0.5"/>' +
    '<circle cx="26" cy="47" r="0.8" fill="currentColor" stroke="none" opacity="0.4"/>',

  sorbet:
    '<ellipse cx="32" cy="58" rx="14" ry="3" opacity="0.3"/>' +
    '<path d="M18 25 L46 25 L42 52 C42 54, 40 56, 32 56 C24 56, 22 54, 22 52 Z"/>' +
    '<path d="M18 25 L46 25"/>' +
    '<path d="M20 31 L44 31"/>' +
    '<path d="M40 25 L40 8 C40 6, 44 6, 44 8 L44 25"/>' +
    /* 冰晶 / 勺痕 */
    '<path d="M26 38 C28 36, 30 40, 32 37 C34 34, 36 38, 38 36" opacity="0.4"/>' +
    '<path d="M42 12 L46 10 M44 16 L48 14" opacity="0.5"/>',

  /* ---------- 饮品 ---------- */
  cocktail:
    '<ellipse cx="32" cy="58" rx="14" ry="3" opacity="0.3"/>' +
    '<path d="M9 22 L55 22 L32 43 Z"/>' +
    '<path d="M32 43 L32 54"/>' +
    '<path d="M21 54 L43 54"/>' +
    '<circle cx="32" cy="29" r="3"/>' +
    '<path d="M27 25 L40 30"/>' +
    /* 橄榄签 */
    '<path d="M38 26 L48 18"/>' +
    '<circle cx="48" cy="17" r="2"/>' +
    '<path d="M14 24 C18 20, 22 24, 26 20" opacity="0.35"/>',

  wine:
    '<ellipse cx="32" cy="58" rx="14" ry="3" opacity="0.3"/>' +
    '<path d="M15 13 C15 29, 22 37, 32 37 C42 37, 49 29, 49 13 Z"/>' +
    '<path d="M15 13 L49 13"/>' +
    '<path d="M32 37 L32 50"/>' +
    '<path d="M21 54 L43 54"/>' +
    '<path d="M24 54 C24 50, 40 50, 40 54"/>' +
    '<path d="M17 23 C24 25, 40 25, 47 23"/>' +
    /* 液面高光 */
    '<path d="M20 28 C26 30, 38 30, 44 28" opacity="0.4"/>',

  coffee:
    '<ellipse cx="32" cy="58" rx="18" ry="3" opacity="0.3"/>' +
    '<path d="M14 23 L14 41 C14 49, 22 53, 32 53 C42 53, 50 49, 50 41 L50 23 Z"/>' +
    '<path d="M8 57 L56 57"/>' +
    '<path d="M50 29 C57 29, 59 35, 56 39 C54 41, 51 41, 50 38"/>' +
    '<path d="M23 15 C21 11, 25 9, 23 4 M32 15 C30 11, 34 9, 32 4 M41 15 C39 11, 43 9, 41 4"/>' +
    /* 杯中波纹 */
    '<path d="M20 33 C24 35, 28 32, 32 34 C36 36, 40 33, 44 35" opacity="0.4"/>',

  tea:
    '<ellipse cx="32" cy="56" rx="18" ry="3" opacity="0.3"/>' +
    '<path d="M14 33 C14 22, 24 18, 34 18 C45 18, 51 24, 51 34 C51 45, 45 49, 34 49 C24 49, 14 45, 14 33 Z"/>' +
    '<path d="M51 29 C58 27, 60 21, 57 14"/>' +
    '<path d="M24 18 C24 13, 30 11, 34 11 C38 11, 44 13, 44 18"/>' +
    '<circle cx="34" cy="9" r="2"/>' +
    '<path d="M14 29 C5 29, 3 38, 8 43 C11 45, 14 44, 14 42"/>' +
    '<path d="M22 30 C26 33, 30 36, 34 33"/>' +
    /* 蒸汽 */
    '<path d="M28 14 C27 10, 29 8, 28 5 M38 14 C37 10, 39 8, 38 5" opacity="0.45"/>',

  /* ---------- UI 状态图标 ---------- */
  candle:
    '<path d="M32 5 C27 12, 35 15, 31 22 C28 18, 27 20, 27 15 C27 10, 32 8, 32 5 Z"/>' +
    '<path d="M23 24 L23 54 C23 57, 41 57, 41 54 L41 24 Z"/>' +
    '<path d="M23 24 C28 27, 31 22, 35 25 C38 27, 39 23, 41 24"/>' +
    '<path d="M17 57 L47 57"/>' +
    '<path d="M32 22 L32 27"/>' +
    /* 蜡泪 */
    '<path d="M26 30 C25 36, 27 40, 26 44 M38 32 C39 38, 37 42, 38 46" opacity="0.45"/>',

  door:
    '<path d="M16 9 L16 56 L48 56 L48 9"/>' +
    '<path d="M16 9 C24 5, 40 5, 48 9"/>' +
    '<circle cx="42" cy="33" r="1.6" fill="currentColor" stroke="none"/>' +
    '<path d="M9 56 L55 56"/>' +
    '<path d="M22 18 L22 50 M30 18 L30 40"/>' +
    /* 门缝光 */
    '<path d="M32 12 L32 52" opacity="0.25"/>',

  plate:
    '<ellipse cx="32" cy="33" rx="22" ry="17"/>' +
    '<ellipse cx="32" cy="33" rx="12" ry="8.5"/>' +
    '<path d="M6 28 L6 44 M3 28 L9 28"/>' +
    '<path d="M58 28 L58 44 M58 28 C56 23, 60 23, 58 28"/>' +
    /* 刀叉细节 */
    '<path d="M6 32 L6 40 M58 32 C59 28, 57 28, 58 32" opacity="0.5"/>',

  /* 猫头鹰先生 Mr. Owl —— 隐藏菜单主角 */
  owl:
    '<ellipse cx="32" cy="54" rx="16" ry="3.5" opacity="0.3"/>' +
    '<path d="M14 22 C10 12, 22 8, 28 14"/>' +
    '<path d="M50 22 C54 12, 42 8, 36 14"/>' +
    '<path d="M14 22 C12 35, 18 48, 32 48 C46 48, 52 35, 50 22 C44 28, 36 28, 32 24 C28 28, 20 28, 14 22 Z"/>' +
    '<circle cx="24" cy="28" r="5" fill="var(--paper, #ede2c8)" stroke="currentColor"/>' +
    '<circle cx="40" cy="28" r="5" fill="var(--paper, #ede2c8)" stroke="currentColor"/>' +
    '<circle cx="24" cy="28" r="2" fill="currentColor" stroke="none"/>' +
    '<circle cx="40" cy="28" r="2" fill="currentColor" stroke="none"/>' +
    '<path d="M32 33 L29 38 L35 38 Z" fill="currentColor" stroke="none"/>' +
    '<path d="M22 44 C24 46, 26 45, 26 43 M42 44 C40 46, 38 45, 38 43"/>' +
    /* 胸羽 */
    '<path d="M26 40 C28 42, 30 40, 32 42 C34 44, 36 42, 38 40" opacity="0.4"/>',

  /* 后厨看板 */
  bell:
    '<path d="M32 8 C24 8, 18 16, 18 26 L18 40 L46 40 L46 26 C46 16, 40 8, 32 8 Z"/>' +
    '<path d="M14 40 L50 40"/>' +
    '<circle cx="32" cy="6" r="2"/>' +
    '<circle cx="32" cy="48" r="3"/>' +
    '<path d="M22 40 C22 44, 26 46, 32 46 C38 46, 42 44, 42 40" opacity="0.4"/>',

  /* ---------- 新增插画：丰富菜单视觉 ---------- */
  mushroom:
    '<ellipse cx="32" cy="54" rx="16" ry="3.5" opacity="0.3"/>' +
    '<path d="M20 34 C18 22, 26 14, 32 14 C38 14, 46 22, 44 34 Z"/>' +
    '<path d="M28 34 L28 50 C28 53, 36 53, 36 50 L36 34"/>' +
    '<circle cx="26" cy="24" r="1.5" fill="currentColor" stroke="none" opacity="0.5"/>' +
    '<circle cx="36" cy="22" r="1.2" fill="currentColor" stroke="none" opacity="0.5"/>' +
    '<circle cx="32" cy="28" r="1" fill="currentColor" stroke="none" opacity="0.4"/>' +
    '<path d="M22 34 L42 34" opacity="0.5"/>',

  soup:
    '<ellipse cx="32" cy="54" rx="20" ry="4" opacity="0.3"/>' +
    '<path d="M12 34 C12 48, 20 54, 32 54 C44 54, 52 48, 52 34 Z"/>' +
    '<path d="M10 34 L54 34"/>' +
    '<path d="M52 30 C58 28, 60 22, 56 18"/>' +
    /* 汤面波纹 + 蒸汽 */
    '<path d="M18 38 C24 40, 28 36, 32 39 C36 42, 40 38, 46 40" opacity="0.45"/>' +
    '<path d="M24 20 C23 16, 25 14, 24 10 M32 18 C31 14, 33 12, 32 8 M40 20 C39 16, 41 14, 40 10" opacity="0.5"/>',

  bread:
    '<ellipse cx="32" cy="52" rx="20" ry="4" opacity="0.3"/>' +
    '<path d="M10 36 C10 26, 20 20, 32 20 C44 20, 54 26, 54 36 C54 44, 44 48, 32 48 C20 48, 10 44, 10 36 Z"/>' +
    '<path d="M18 28 C22 26, 26 30, 30 27 M34 28 C38 26, 42 30, 46 27"/>' +
    '<path d="M16 38 C24 40, 40 40, 48 38" opacity="0.4"/>' +
    '<path d="M22 24 L24 18 M40 24 L42 18" opacity="0.4"/>',

  cheese:
    '<ellipse cx="32" cy="54" rx="18" ry="3.5" opacity="0.3"/>' +
    '<path d="M12 40 L32 16 L52 40 Z"/>' +
    '<path d="M12 40 L52 40 L48 50 L16 50 Z"/>' +
    '<circle cx="28" cy="34" r="2.5"/>' +
    '<circle cx="38" cy="36" r="1.8"/>' +
    '<circle cx="32" cy="28" r="1.5"/>' +
    '<path d="M18 42 L46 42" opacity="0.4"/>',
};

/** 全部合法图标 key（后台白名单 / 测试共用） */
export const ICON_KEYS = Object.keys(ICONS);

/** 菜品向图标（后台建菜优先展示） */
export const DISH_ICON_KEYS = ICON_KEYS.filter(
  (k) => !['candle', 'door', 'bell'].includes(k),
);

export function isValidIcon(key) {
  return Object.prototype.hasOwnProperty.call(ICONS, key);
}

/**
 * 渲染单个 SVG 图标
 * @param {string} key
 * @param {number} [size=64]
 * @param {string} [title]
 * @param {{ variant?: 'default'|'illustration', strokeWidth?: number }} [opts]
 */
export function renderIcon(key, size, title, opts = {}) {
  const inner = ICONS[key] || ICONS.plate;
  const s = size || 64;
  const variant = opts.variant || 'default';
  const sw = opts.strokeWidth || (variant === 'illustration' ? 1.75 : 2);
  const titleEl = title ? `<title>${escXml(title)}</title>` : '';
  const aria = title ? 'role="img"' : 'aria-hidden="true"';
  const cls = variant === 'illustration' ? 'icon icon--illust' : 'icon';
  // illustration：外圈虚线装饰，像菜单里的插画框
  const frame =
    variant === 'illustration'
      ? '<circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2 3" opacity="0.35"/>'
      : '';
  return (
    `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 64 64" ` +
    `fill="none" stroke="currentColor" stroke-width="${sw}" ` +
    `stroke-linecap="round" stroke-linejoin="round" ${aria}>${titleEl}${frame}${inner}</svg>`
  );
}

function escXml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
