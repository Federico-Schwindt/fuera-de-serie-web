// Expediente 08 — se carga en el navegador solo cuando la persona está en la lista y terminó la cuenta regresiva.
import photo from '../assets/secret/d08.jpg';

export const REVEAL = {
  n: '08',
  name: 'Contrabando',
  family: 'Mate tostado · cuero · palo santo',
  line: 'Lo que se cruzó por el río.',
  profile: 'Yerba mate tostada y cáscara de limón; después palo santo encendido y gamuza. Un perfume que solo podía salir de acá.',
  notes: { top: ['yerba mate tostada', 'cáscara de limón'], heart: ['palo santo', 'gamuza'], base: ['ámbar', 'haba tonka', 'vetiver'] },
  photo: (photo as unknown as { src: string }).src ?? (photo as unknown as string),
};
