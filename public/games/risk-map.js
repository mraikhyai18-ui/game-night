'use strict';
// Classic Risk world: 42 territories, 6 continents, the standard adjacency list.
// Shared by the host (rules) and the phones (drawing). Map space is 1000 x 600.
(function (root) {
  const CONTINENTS = [
    { id: 'na', name: 'North America', bonus: 5 },
    { id: 'sa', name: 'South America', bonus: 2 },
    { id: 'eu', name: 'Europe', bonus: 5 },
    { id: 'af', name: 'Africa', bonus: 3 },
    { id: 'as', name: 'Asia', bonus: 7 },
    { id: 'au', name: 'Australia', bonus: 2 },
  ];

  // [name, continent, seed x, seed y]  (seed = where the army badge sits and the region grows from)
  const T = [
    ['Alaska', 'na', 58, 104], ['Northwest Territory', 'na', 150, 98], ['Greenland', 'na', 340, 62],
    ['Alberta', 'na', 135, 150], ['Ontario', 'na', 205, 158], ['Quebec', 'na', 278, 150],
    ['Western United States', 'na', 145, 212], ['Eastern United States', 'na', 228, 222], ['Central America', 'na', 200, 290],
    ['Venezuela', 'sa', 258, 356], ['Peru', 'sa', 250, 418], ['Brazil', 'sa', 303, 398], ['Argentina', 'sa', 262, 490],
    ['Iceland', 'eu', 420, 100], ['Scandinavia', 'eu', 508, 98], ['Great Britain', 'eu', 416, 162],
    ['Northern Europe', 'eu', 488, 180], ['Western Europe', 'eu', 425, 238], ['Southern Europe', 'eu', 505, 228], ['Ukraine', 'eu', 572, 145],
    ['North Africa', 'af', 458, 335], ['Egypt', 'af', 530, 306], ['East Africa', 'af', 578, 375], ['Congo', 'af', 515, 412],
    ['South Africa', 'af', 532, 478], ['Madagascar', 'af', 608, 472],
    ['Ural', 'as', 670, 110], ['Siberia', 'as', 748, 82], ['Yakutsk', 'as', 840, 66], ['Kamchatka', 'as', 935, 82],
    ['Irkutsk', 'as', 826, 132], ['Mongolia', 'as', 850, 190], ['Japan', 'as', 942, 202], ['Afghanistan', 'as', 655, 200],
    ['China', 'as', 785, 245], ['Middle East', 'as', 598, 268], ['India', 'as', 712, 300], ['Siam', 'as', 802, 318],
    ['Indonesia', 'au', 826, 393], ['New Guinea', 'au', 910, 388], ['Western Australia', 'au', 862, 485], ['Eastern Australia', 'au', 925, 478],
  ];
  const NAMES = T.map((t) => t[0]);
  const I = (n) => { const i = NAMES.indexOf(n); if (i < 0) throw new Error('unknown territory ' + n); return i; };

  const EDGES = [
    ['Alaska', 'Northwest Territory'], ['Alaska', 'Alberta'], ['Alaska', 'Kamchatka'],
    ['Northwest Territory', 'Alberta'], ['Northwest Territory', 'Ontario'], ['Northwest Territory', 'Greenland'],
    ['Greenland', 'Ontario'], ['Greenland', 'Quebec'], ['Greenland', 'Iceland'],
    ['Alberta', 'Ontario'], ['Alberta', 'Western United States'],
    ['Ontario', 'Western United States'], ['Ontario', 'Eastern United States'], ['Ontario', 'Quebec'],
    ['Quebec', 'Eastern United States'],
    ['Western United States', 'Eastern United States'], ['Western United States', 'Central America'],
    ['Eastern United States', 'Central America'], ['Central America', 'Venezuela'],
    ['Venezuela', 'Peru'], ['Venezuela', 'Brazil'], ['Peru', 'Brazil'], ['Peru', 'Argentina'], ['Brazil', 'Argentina'],
    ['Brazil', 'North Africa'],
    ['Iceland', 'Great Britain'], ['Iceland', 'Scandinavia'],
    ['Scandinavia', 'Great Britain'], ['Scandinavia', 'Northern Europe'], ['Scandinavia', 'Ukraine'],
    ['Great Britain', 'Northern Europe'], ['Great Britain', 'Western Europe'],
    ['Northern Europe', 'Ukraine'], ['Northern Europe', 'Southern Europe'], ['Northern Europe', 'Western Europe'],
    ['Western Europe', 'Southern Europe'], ['Western Europe', 'North Africa'],
    ['Southern Europe', 'Ukraine'], ['Southern Europe', 'Middle East'], ['Southern Europe', 'Egypt'], ['Southern Europe', 'North Africa'],
    ['Ukraine', 'Ural'], ['Ukraine', 'Afghanistan'], ['Ukraine', 'Middle East'],
    ['North Africa', 'Egypt'], ['North Africa', 'East Africa'], ['North Africa', 'Congo'],
    ['Egypt', 'Middle East'], ['Egypt', 'East Africa'],
    ['East Africa', 'Congo'], ['East Africa', 'South Africa'], ['East Africa', 'Madagascar'], ['East Africa', 'Middle East'],
    ['Congo', 'South Africa'], ['South Africa', 'Madagascar'],
    ['Ural', 'Siberia'], ['Ural', 'China'], ['Ural', 'Afghanistan'],
    ['Siberia', 'Yakutsk'], ['Siberia', 'Irkutsk'], ['Siberia', 'Mongolia'], ['Siberia', 'China'],
    ['Yakutsk', 'Kamchatka'], ['Yakutsk', 'Irkutsk'],
    ['Kamchatka', 'Irkutsk'], ['Kamchatka', 'Mongolia'], ['Kamchatka', 'Japan'],
    ['Irkutsk', 'Mongolia'], ['Mongolia', 'Japan'], ['Mongolia', 'China'],
    ['Afghanistan', 'China'], ['Afghanistan', 'India'], ['Afghanistan', 'Middle East'],
    ['China', 'Siam'], ['China', 'India'], ['Middle East', 'India'], ['India', 'Siam'],
    ['Siam', 'Indonesia'], ['Indonesia', 'New Guinea'], ['Indonesia', 'Western Australia'],
    ['New Guinea', 'Western Australia'], ['New Guinea', 'Eastern Australia'], ['Western Australia', 'Eastern Australia'],
  ].map(([a, b]) => [I(a), I(b)]);

  const ADJ = NAMES.map(() => []);
  for (const [a, b] of EDGES) { ADJ[a].push(b); ADJ[b].push(a); }

  // Low-poly land outlines. Each polygon lists which territories may claim its pixels.
  const LAND = [
    { terr: ['Alaska', 'Northwest Territory', 'Alberta', 'Ontario', 'Quebec', 'Western United States', 'Eastern United States', 'Central America'],
      pts: [[20, 100], [45, 78], [90, 70], [140, 62], [190, 64], [230, 55], [262, 72], [250, 95], [275, 105], [300, 118], [322, 132], [334, 152], [318, 176], [292, 188], [282, 208], [268, 232], [255, 255], [234, 268], [222, 284], [232, 302], [246, 320], [238, 334], [216, 324], [194, 314], [172, 300], [152, 282], [130, 260], [114, 234], [106, 206], [96, 178], [80, 150], [60, 138], [40, 128], [22, 118]] },
    { terr: ['Greenland'], pts: [[288, 40], [322, 24], [372, 26], [398, 44], [384, 74], [356, 98], [334, 106], [314, 90], [302, 64]] },
    { terr: ['Venezuela', 'Peru', 'Brazil', 'Argentina'],
      pts: [[234, 342], [262, 332], [292, 344], [324, 360], [348, 382], [342, 410], [322, 432], [302, 452], [287, 478], [273, 506], [263, 536], [250, 550], [244, 520], [240, 490], [236, 460], [228, 430], [220, 400], [220, 370]] },
    { terr: ['Iceland'], pts: [[400, 95], [424, 86], [442, 96], [432, 112], [406, 113]] },
    { terr: ['Great Britain'], pts: [[404, 150], [420, 136], [434, 150], [430, 175], [414, 188], [400, 172]] },
    { terr: ['Scandinavia'], pts: [[464, 112], [480, 76], [510, 58], [542, 60], [550, 84], [532, 100], [517, 124], [502, 146], [486, 141], [474, 126]] },
    { terr: ['Northern Europe', 'Western Europe', 'Southern Europe', 'Ukraine', 'Ural', 'Siberia', 'Yakutsk', 'Kamchatka', 'Irkutsk', 'Mongolia', 'Afghanistan', 'China', 'Middle East', 'India', 'Siam'],
      pts: [[394, 252], [400, 226], [420, 214], [432, 196], [452, 184], [466, 162], [490, 154], [520, 152], [548, 136], [560, 110], [576, 94], [610, 80], [650, 68], [700, 54], [760, 40], [830, 34], [900, 40], [962, 50], [986, 70], [976, 96], [956, 120], [948, 142], [926, 152], [906, 172], [890, 202], [872, 226], [860, 252], [846, 282], [834, 312], [818, 338], [796, 348], [780, 322], [762, 302], [742, 322], [726, 348], [704, 332], [690, 302], [668, 296], [652, 322], [630, 332], [606, 312], [586, 292], [571, 272], [556, 262], [540, 256], [525, 264], [512, 254], [496, 264], [480, 252], [460, 264], [440, 268], [420, 270]] },
    { terr: ['Japan'], pts: [[924, 182], [946, 170], [958, 186], [950, 216], [935, 236], [924, 222], [931, 202]] },
    { terr: ['North Africa', 'Egypt', 'East Africa', 'Congo', 'South Africa'],
      pts: [[414, 302], [440, 282], [480, 276], [520, 283], [556, 291], [576, 311], [590, 340], [620, 352], [612, 382], [596, 412], [580, 442], [565, 472], [550, 502], [530, 522], [510, 520], [496, 492], [490, 462], [480, 432], [470, 402], [446, 386], [426, 372], [410, 342]] },
    { terr: ['Madagascar'], pts: [[600, 456], [612, 444], [621, 460], [613, 496], [601, 502], [595, 480]] },
    { terr: ['Indonesia'], pts: [[788, 386], [814, 374], [846, 384], [862, 400], [836, 412], [804, 406]] },
    { terr: ['New Guinea'], pts: [[878, 380], [910, 370], [946, 384], [936, 402], [900, 404], [880, 396]] },
    { terr: ['Western Australia', 'Eastern Australia'],
      pts: [[820, 462], [850, 440], [886, 430], [922, 434], [952, 455], [962, 490], [946, 522], [910, 537], [870, 532], [840, 520], [822, 496]] },
  ].map((l) => ({ terr: l.terr.map(I), pts: l.pts }));

  const MAP = {
    W: 1000, H: 600,
    CONTINENTS,
    TERR: T.map(([name, cont, x, y], i) => ({ i, name, cont, x, y, cards: ['infantry', 'cavalry', 'artillery'][i % 3] })),
    NAMES, ADJ, EDGES, LAND,
    WRAP: [[I('Alaska'), I('Kamchatka')]], // drawn across the map edge
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = MAP;
  else root.RISK_MAP = MAP;
})(this);
