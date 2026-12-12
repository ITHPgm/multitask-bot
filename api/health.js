import { checkDatabase } from '../src/db.js';
export default async function handler(req,res) {
  try { await checkDatabase(); return res.status(200).json({ok:true,storage:'mysql'}); }
  catch { return res.status(503).json({ok:false,storage:'mysql',error:'Database unavailable'}); }
}
