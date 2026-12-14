// מפות השלבים.
// כל שורה = 12 תווים (12 עמודות). כל תו = סוג לבנה:
//   .  ריק
//   n  רגילה      (1 מכה)
//   s  חזקה       (2 מכות)
//   a  משוריינת   (3 מכות)
//   m  מתכת       (לא נשברת)
//   x  נפיצה      (שוברת את השכנות)
// speed = מהירות הכדור ההתחלתית (פיקסלים לשנייה)

export const LEVELS = [
  {
    speed: 290,
    map: [
      'nnnnnnnnnnnn',
      'nnnnnnnnnnnn',
      'nnnsnnnnsnnn',
      'nnnnnxxnnnnn',
      'nnnnnnnnnnnn',
    ],
  },
  {
    speed: 315,
    map: [
      'ssssssssssss',
      'nnnnnxxnnnnn',
      'nnnnnnnnnnnn',
      'nssnnnnnnssn',
      'nnnnnnnnnnnn',
      '..nnnnnnnn..',
    ],
  },
  {
    speed: 340,
    map: [
      '.....aa.....',
      '....ssss....',
      '...nnxxnn...',
      '..nnnnnnnn..',
      '.ssssssssss.',
      'nnnnnnnnnnnn',
      'mm..mmmm..mm',
    ],
  },
  {
    speed: 365,
    map: [
      'aaaaaaaaaaaa',
      'snsnsnsnsnsn',
      'nxnnnxxnnnxn',
      'ssssssssssss',
      'nnnmnnnnmnnn',
      'nnnmnnnnmnnn',
      'xnnnnnnnnnnx',
    ],
  },
  {
    speed: 390,
    map: [
      'm.aaaaaaaa.m',
      'm.sxssssxs.m',
      'm.nnnnnnnn.m',
      'maaaannaaaam',
      'snnnnxxnnnns',
      'ssssssssssss',
      'nnnmmnnmmnnn',
    ],
  },
  {
    speed: 415,
    map: [
      'aaaaaaaaaaaa',
      'asxssaassxsa',
      'ssssssssssss',
      'a.m.aaaa.m.a',
      'nxnnxnnxnnxn',
      'aaaaaaaaaaaa',
      'ssssssssssss',
      'mmm..mm..mmm',
    ],
  },
];

export const LEVEL_COUNT = LEVELS.length;
