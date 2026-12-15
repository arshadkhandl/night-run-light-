// Each mission is a list of steps the game walks through.
export const MISSIONS = [
  { title: "Pehla Din", giver: "Meera", reward: 500,
    intro: "Arjun, shehar mein naye ho? Paas khadi gaadi lo aur mere garage pahuncho.",
    steps: [
      { type: "vehicle", at: [-4, -52], car: "sedan", color: 0x2a9d8f, text: "Hari gaadi mein baitho (E / ENTER)" },
      { type: "go", at: [-40, -74], inCar: true, text: "Gaadi Meera ke garage le jao" }
    ] },
  { title: "Garam Delivery", giver: "Meera", reward: 1200,
    intro: "Khana thanda nahi hona chahiye. Teen jagah delivery karo, time kam hai!",
    steps: [
      { type: "go", at: [-200, -74], text: "Chai & Food se order uthao" },
      { type: "go", at: [-320, 160], time: 45, text: "Pehli delivery" },
      { type: "go", at: [80, 320], time: 45, text: "Doosri delivery" },
      { type: "go", at: [320, -160], time: 45, text: "Aakhri delivery" }
    ] },
  { title: "Gaadi Wapsi", giver: "Meera", reward: 3000,
    intro: "Mere dost ki laal Toofan GT koi Sunrise Town le gaya. Highway se jao aur wapas lao.",
    steps: [
      { type: "vehicle", at: [1440, 74], car: "sports", color: 0xd1123f, text: "Sunrise Town mein laal Toofan GT dhoondho" },
      { type: "go", at: [-40, -74], inCar: "mission", wanted: 2, text: "Toofan GT garage pahunchao" }
    ] },
  { title: "Street King", giver: "Kabir", reward: 2500,
    intro: "Main Kabir. Is shehar ki sadak meri hai. Himmat hai to race karo.",
    steps: [
      { type: "vehicle", at: [4, -30], car: "sports", color: 0xf2b705, text: "Race wali peeli gaadi mein baitho" },
      { type: "race", points: [[0, 0], [0, 240], [240, 240], [240, -80], [-160, -80], [-160, -240], [0, -240], [0, 0]], text: "Kabir ko harao" }
    ] },
  { title: "Police Se Bachke", giver: "Meera", reward: 4000,
    intro: "Kisi ne tumhara naam police ko de diya hai. Pakde mat jaana!",
    steps: [{ type: "escape", wanted: 3, text: "Police ko chakma do (stars khatam karo)" }] },
  { title: "Flight Pakdo", giver: "Meera", reward: 3500,
    intro: "VIP ki flight nikalne wali hai. Airport tak toofani speed se jao.",
    steps: [
      { type: "vehicle", at: [4, -130], car: "taxi", color: 0xffc300, text: "Taxi mein baitho" },
      { type: "go", at: [0, -740], inCar: true, time: 55, text: "Airport pahuncho" }
    ] },
  { title: "Gang Ka Ant", giver: "Meera", reward: 8000,
    intro: "Kabir ka gang airport hangar par hai. Ye lo pistol ke rounds. Aakhri kaam!",
    steps: [
      { type: "gang", at: [130, -715], count: 6, ammo: 60, text: "Hangar par gang ko harao (laal shirt)" },
      { type: "go", at: [-40, -74], text: "Meera ke garage lautkar aao" }
    ] }
];
export const CONTACT = { x: -40, z: -76 };
