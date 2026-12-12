import 'dotenv/config';
import { config } from './src/config.js';
import { checkDatabase } from './src/db.js';
import { telegram } from './src/telegram.js';
import { handleUpdate } from './src/bot.js';

await checkDatabase();
if(!config.polling) throw new Error('Set POLLING=true for local long polling, or deploy with webhook mode.');
let offset=0, running=true;
async function poll() {
  while(running) {
    try {
      const updates=await telegram('getUpdates',{offset,timeout:25,allowed_updates:['message','callback_query','pre_checkout_query']});
      for(const update of updates) {
        offset=update.update_id+1;
        try { await handleUpdate(update); }
        catch(error) { console.error(`Update ${update.update_id} failed:`,error.message); }
      }
    } catch(error) {
      console.error('Polling error:',error.message);
      await new Promise(resolve=>setTimeout(resolve,3000));
    }
  }
}
process.on('SIGINT',()=>{running=false;process.exit(0);});
process.on('SIGTERM',()=>{running=false;process.exit(0);});
console.log('ITH MultiTask Bot is running with MySQL storage.');
await poll();
