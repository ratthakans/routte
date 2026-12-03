// A sample Route Pass in the exact shape the backend returns (contract v2:
// pass_route_public / pass_wallet → route; money in satang, stops nested in the route).
// Used by `?mock=1`, and as the static data the public site prerenders for known slugs.
// The photos are stand-ins from the repo's own CC0 set (see Landing credits), not Phuket places:
// real routes bring hero_url / photo_url from the backend.
import heroPhoto from '@/assets/landing/potter.webp';
import photoCoffee from '@/assets/stop-coffee.webp';
import photoArt from '@/assets/stop-art.webp';
import photoFood from '@/assets/stop-food.webp';
import photoBistro from '@/assets/stop-bistro.webp';
/* eslint-disable @typescript-eslint/no-explicit-any */
export const SAMPLE_ROUTE: Record<string, any> = {
  id: '00000000-0000-4000-8000-000000000001', slug: 'phuket-old-town-slow', city: 'Phuket', area: 'Old Town',
  vibe: 'slow_architectural', kind: 'full', status: 'live',
  title_en: 'Slow Old Town — shophouses, kopi and print', title_th: 'เมืองเก่าแบบช้า ๆ — ห้องแถว กาแฟ และงานพิมพ์',
  blurb_en: 'Four stops in one neighbourhood, one unhurried day: coffee, craft, lunch and a zero-proof toast. Walk it in your own time.',
  blurb_th: 'สี่จุดในย่านเดียว หนึ่งวันแบบไม่เร่งรีบ กาแฟ งานคราฟต์ มื้อเที่ยง และเครื่องดื่มไร้แอลกอฮอล์ เดินตามจังหวะของคุณเอง',
  hero_url: heroPhoto.src, price_satang: 129000, store_value_satang: 155000, valid_days: 30,
  stops: [
    {
      id: '00000000-0000-4000-8000-0000000000a1', position: 1, time_slot: '09:00', poi_id: null, venue: 'Thalang Kopi Counter',
      lat: 7.8847, lng: 98.3883, photo_url: photoCoffee.src,
      title_en: 'Kopi and kaya toast on Thalang Road', title_th: 'กาแฟโบราณและขนมปังสังขยา ถนนถลาง',
      menu_en: 'Hand-dripped kopi + kaya toast set', menu_th: 'กาแฟโบราณ + ขนมปังสังขยา 1 เซ็ต',
      why_en: 'The shophouse has pulled coffee since the tin-mining days. Sit at the marble counter — the owner still decides the sugar for you.',
      why_th: 'ห้องแถวนี้ชงกาแฟมาตั้งแต่ยุคเหมืองดีบุก นั่งที่เคาน์เตอร์หินอ่อน แล้วให้เจ้าของร้านเป็นคนกำหนดความหวานให้คุณ',
      store_value_satang: 40000,
    },
    {
      id: '00000000-0000-4000-8000-0000000000a2', position: 2, time_slot: '10:30', poi_id: null, venue: 'Soi Romanee Print Studio',
      lat: 7.8841, lng: 98.3865, photo_url: photoArt.src,
      title_en: 'Pull your own print on Soi Romanee', title_th: 'พิมพ์ภาพของคุณเองที่ซอยรมณีย์',
      menu_en: 'Block-print a postcard + tea', menu_th: 'พิมพ์บล็อกโปสการ์ด 1 ใบ + ชา',
      why_en: 'A two-person studio in a Sino-Portuguese shophouse. The blocks are carved from old doorframes of the street itself.',
      why_th: 'สตูดิโอเล็ก ๆ สองคนในห้องแถวชิโน-โปรตุกีส บล็อกพิมพ์แกะจากวงกบประตูเก่าของย่านนี้',
      store_value_satang: 35000,
    },
    {
      id: '00000000-0000-4000-8000-0000000000a3', position: 3, time_slot: '12:30', poi_id: null, venue: 'Dibuk Road Noodle House',
      lat: 7.8832, lng: 98.3871, photo_url: photoFood.src,
      title_en: 'Hokkien mee lunch on Dibuk Road', title_th: 'หมี่ฮกเกี้ยนมื้อเที่ยง ถนนดีบุก',
      menu_en: 'Hokkien noodles + herbal iced tea', menu_th: 'หมี่ฮกเกี้ยน + ชาสมุนไพรเย็น',
      why_en: 'Third generation, one wok, one recipe. Ask for the chilli that is not on the table.',
      why_th: 'รุ่นที่สามแล้ว กระทะเดียว สูตรเดียว ลองขอพริกที่ไม่ได้วางไว้บนโต๊ะดู',
      store_value_satang: 45000,
    },
    {
      id: '00000000-0000-4000-8000-0000000000a4', position: 4, time_slot: '15:00', poi_id: null, venue: 'Krabi Road Zero-Proof Bar',
      lat: 7.8858, lng: 98.3894, photo_url: photoBistro.src,
      title_en: 'Zero-proof tasting to close the day', title_th: 'เครื่องดื่มไร้แอลกอฮอล์ ปิดท้ายวัน',
      menu_en: 'Three-glass zero-proof flight (0.0% ABV)', menu_th: 'เซ็ตเครื่องดื่มไร้แอลกอฮอล์ 3 แก้ว (0.0%)',
      why_en: 'Local fruit, bitter bark and smoked tea, built into drinks that taste like the afternoon. No alcohol.',
      why_th: 'ผลไม้ท้องถิ่น เปลือกไม้ขม และชารมควัน ผสมเป็นเครื่องดื่มรสบ่ายแก่ ๆ ไม่มีแอลกอฮอล์',
      store_value_satang: 35000,
    },
  ],
};
