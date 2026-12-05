// Fuera de Serie — contenido del concepto.
// Fragancias, notas, precios y fechas de etapas son ILUSTRATIVOS (propuesta de diseño).

/** Apertura del expediente: 17/12/2026 20:00 (Argentina, UTC-3). */
export const LAUNCH_ISO = '2026-12-17T23:00:00Z';
/** Fin de la etapa 02 (48 h solo lista). */
export const STAGE2_END_ISO = '2026-12-19T23:00:00Z';

export const BRAND = {
  name: 'Fuera de Serie',
  handle: '@fueradeserie.perfumes',
  instagram: 'https://www.instagram.com/fueradeserie.perfumes/',
  city: 'Bs. As.',
  founders: 'Jere y Abril',
  bottlesPerFragrance: 80,
  ratio: '580.834',
  trials: 140,
  months: 7,
};

/** Para producción: URL de un endpoint (Google Apps Script, Formspree, etc.). Vacío = el concepto guarda localmente. */
export const WAITLIST_ENDPOINT = '';
/** Número de WhatsApp de la marca para confirmar reservas (formato internacional sin +). Vacío = no se muestra el botón. */
export const BRAND_WHATSAPP = '';

export type KitId = 'fem' | 'masc' | 'full';

export const KITS: Record<KitId, { id: KitId; name: string; short: string; content: string; price: number; img?: 'kit_f' | 'kit_m' }> = {
  fem: { id: 'fem', name: 'Carpeta femenina', short: 'Femenina', content: '4 fragancias × 5 ml', price: 74900, img: 'kit_f' },
  masc: { id: 'masc', name: 'Carpeta masculina', short: 'Masculina', content: '4 fragancias × 5 ml', price: 74900, img: 'kit_m' },
  full: { id: 'full', name: 'Expediente completo', short: 'Las dos carpetas', content: '8 fragancias × 5 ml', price: 139900 },
};

export const PREPAY_DISCOUNT = 0.15;
export const STAGE3_MARKUP = 0.1;

export const STAGES = [
  { n: '01', name: 'Preventa', when: 'Hasta el 17.12', detail: 'Pagando por adelantado: 15% off y precio congelado.', rule: 'prepay' },
  { n: '02', name: 'Apertura', when: '17 al 19.12 · solo lista', detail: 'Precio de lanzamiento. La primera edición se vende solo a la lista.', rule: 'list' },
  { n: '03', name: 'Remanente', when: 'Si queda stock', detail: 'Lo que sobre se abre al público, 10% más caro.', rule: 'markup' },
] as const;

export const money = (n: number) => '$ ' + Math.round(n).toLocaleString('es-AR');
export const round100 = (n: number) => Math.round(n / 100) * 100;
export const prepayPrice = (p: number) => Math.round(p * (1 - PREPAY_DISCOUNT));
export const stage3Price = (p: number) => round100(p * (1 + STAGE3_MARKUP));

export type Fragrance = {
  n: string;
  name: string;
  kit: 'fem' | 'masc';
  family: string;
  line: string;
  profile: string;
  notes: { top: string[]; heart: string[]; base: string[] };
  img: string;
  tint: string;
};

export const FRAGRANCES: Fragrance[] = [
  {
    n: '01', name: 'Coartada', kit: 'fem', family: 'Floral blanco · almizclado',
    line: 'Parece inocente. Ese es el plan.',
    profile: 'Luminoso y limpio, con un fondo de piel que aparece cuando alguien se acerca demasiado.',
    notes: { top: ['pera', 'bergamota'], heart: ['jazmín sambac', 'azahar'], base: ['almizcle blanco', 'cedro'] },
    img: 'd01', tint: '#e9dca2',
  },
  {
    n: '02', name: 'Cómplice', kit: 'fem', family: 'Gourmand · especiado',
    line: 'Siempre te cubre.',
    profile: 'Cálido y adictivo, pero cortado para que no se vuelva postre. De los que dejan estela.',
    notes: { top: ['cardamomo', 'mandarina'], heart: ['café tostado', 'iris'], base: ['vainilla bourbon', 'haba tonka'] },
    img: 'd02', tint: '#d9962f',
  },
  {
    n: '03', name: 'Señuelo', kit: 'fem', family: 'Chipre · frutal verde',
    line: 'Lo primero que olés es la trampa.',
    profile: 'Arranca jugoso y verde. A los veinte minutos cambia de cara y se pone serio.',
    notes: { top: ['higo verde', 'pimienta rosa'], heart: ['rosa damascena', 'hoja de higuera'], base: ['pachulí', 'musgo'] },
    img: 'd03', tint: '#cfd28a',
  },
  {
    n: '04', name: 'Incógnita', kit: 'fem', family: 'Almizclado · piel',
    line: 'Nunca huele igual en dos personas.',
    profile: 'Casi invisible en el frasco. En la piel se vuelve tuyo, y en nadie huele igual.',
    notes: { top: ['aldehídos', 'semilla de ambreta'], heart: ['iris', 'flor de algodón'], base: ['almizcle', 'ambroxan', 'cachemira'] },
    img: 'd04', tint: '#f1dfdc',
  },
  {
    n: '05', name: 'Prófugo', kit: 'masc', family: 'Aromático · marino',
    line: 'Huele a irse sin avisar.',
    profile: 'Fresco, salado y con un picante que despierta. Fresco sin ser el azul de siempre.',
    notes: { top: ['pomelo rosado', 'jengibre', 'sal marina'], heart: ['salvia', 'lavanda'], base: ['vetiver', 'ambroxan'] },
    img: 'd05', tint: '#bfe0dc',
  },
  {
    n: '06', name: 'Alias', kit: 'masc', family: 'Cuero · tabaco',
    line: 'Nadie sabe tu nombre real.',
    profile: 'Oscuro, seco y con historia. Para la noche, o para cuando querés que sea de noche.',
    notes: { top: ['pimienta negra', 'ron'], heart: ['hoja de tabaco', 'cuero'], base: ['vainilla', 'benjuí', 'cedro'] },
    img: 'd06', tint: '#b7621d',
  },
  {
    n: '07', name: 'Móvil', kit: 'masc', family: 'Amaderado · ahumado',
    line: 'Todo tiene un motivo.',
    profile: 'Ahumado y elegante. Se queda en la ropa hasta el otro día.',
    notes: { top: ['elemi', 'pimienta de Sichuan'], heart: ['incienso', 'abedul ahumado'], base: ['cedro de Virginia', 'vetiver', 'ámbar gris'] },
    img: 'd07', tint: '#c9a274',
  },
];

/** El 08 público: sin nombre ni notas. Lo revelado vive en src/data/secret.ts y se carga aparte. */
export const MYSTERY = {
  n: '08', kit: 'masc' as const,
  title: 'el último',
  clues: [
    { k: 'Pista 01', t: 'Ningún perfume masivo lo tiene.' },
    { k: 'Pista 02', t: 'Lo tomás todos los días.' },
    { k: 'Pista 03', t: 'Arde lento.' },
    { k: 'Pista 04', t: 'Es de acá. Bien de acá.' },
  ],
};

export const FAQ = [
  { q: '¿Qué es un microlote?', a: 'Una producción chica y numerada: 80 frascos por fragancia. Cuando se terminan, se terminan. No hay reposición ni segunda tanda de la misma edición.' },
  { q: '¿Anotarme me obliga a comprar?', a: 'No. Reservar tu lugar es gratis. Solo pagás si querés congelar el precio de preventa con 15% off, o cuando abra la venta el 17 de diciembre.' },
  { q: '¿Qué trae el kit descubrimiento?', a: 'Cuatro fragancias de 5 ml de la carpeta que elijas, en su caja numerada. Alcanza para usar cada una varios días y decidir con tu piel, no con un papel.' },
  { q: '¿Qué es el expediente 08?', a: 'La octava fragancia de la edición, la última que encontramos. Su nombre y sus notas se revelan el 17 de diciembre, y solo para las personas que están en la lista.' },
  { q: '¿Por qué los precios suben por etapa?', a: 'Porque la primera edición es para quienes llegaron primero. En preventa pagás menos; en la apertura, el precio de lanzamiento; y si sobra algo, sale al público más caro.' },
  { q: '¿Hacen envíos?', a: 'Sí, a todo el país. Despachamos después de la apertura y te pasamos el seguimiento por WhatsApp.' },
  { q: '¿Por qué no fabrican más?', a: 'Porque cuando algo se vuelve masivo pierde parte de lo que lo hace especial. Esa es toda la idea de Fuera de Serie.' },
];

export const PROVINCES = [
  'Buenos Aires', 'CABA', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja',
  'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán',
];
