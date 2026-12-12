// Ar Jonavoje šviečia saulė (apytiksliai, pagal saulės aukštį). Naudoja oro vaizdas ir oro garsas.
export const sunUp = (d = new Date()) => {
  const rad = Math.PI / 180, lat = 55.08 * rad;
  const dayOfYear = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
  const decl = 23.44 * rad * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
  const hourAngle = ((d.getUTCHours() + d.getUTCMinutes() / 60 + 24.28 / 15 - 12) * 15) * rad;
  return Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle) > -0.014;
};
