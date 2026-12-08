export const modules = [
  { id: 'oversikt', title: 'Översikt', permissions: ['planning.read', 'event.manage', 'sponsor.read', 'cms.read', 'staff.schedule.read', 'staff.ledger.read', 'ticketing.read', 'truck.moderate', 'bar.request.read', 'bar.request.create', 'bar.kitchen.read', 'bar.kitchen.write', 'bar.products.write', 'users.manage', 'users.read', 'roles.manage', 'devices.manage'], description: 'Samlad överblick över eventets administration.' },
  { id: 'sponsorer', title: 'Sponsorer', permissions: ['sponsor.read'], description: 'Här samlas sponsoravtal, nivåer och publicering.' },
  { id: 'program', title: 'Program', permissions: ['planning.read', 'event.manage'], description: 'Här samlas programpunkter, scener och planering.' },
  { id: 'funktionarer', title: 'Funktionärer & schema', permissions: ['staff.manage', 'staff.schedule.read', 'staff.ledger.read', 'staff.ledger.write', 'staff.ledger.checkin', 'staff.ledger.archive'], description: 'Funktionärer, bemanning, publicerat schema och personalliggare.' },
  { id: 'biljetter', title: 'Biljetter', permissions: ['ticketing.read'], description: 'Här samlas biljettöversikten från Pretix.' },
  { id: 'truckar', title: 'Truckprofiler', permissions: ['truck.moderate'], description: 'Granska truckprofiler och samtycke före publicering.' },
  { id: 'innehall', title: 'Innehåll/hemsida', permissions: ['cms.read'], description: 'Här samlas nyheter, utkast och publicering till hemsidan.' },
  { id: 'bar', title: 'Bar & kök', permissions: ['bar.request.read', 'bar.request.create', 'bar.kitchen.read', 'bar.kitchen.write', 'bar.products.write'], description: 'Här samlas barens och kökets arbetsflöden.' },
  { id: 'installningar', title: 'Inställningar', permissions: ['event.manage', 'users.read', 'users.manage', 'roles.manage', 'devices.manage'], description: 'Här samlas eventinställningar, användare och roller.' },
] as const;
export type AdminModule = typeof modules[number];
