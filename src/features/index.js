import { calculate } from './calculator.js';
import { qrImageUrl } from './qr.js';
import { shortenUrl } from './url-shortener.js';
import { weatherFor } from './weather.js';
import { convertCurrency } from './currency.js';
import { textStats } from './text-stats.js';
import { createPassword } from './password.js';
import { createUuid } from './uuid.js';
import { randomNumber } from './random.js';
import { convertUnits } from './unit-converter.js';
import { createSlug } from './slug.js';
import { hashText } from './hash.js';
import { splitBill } from './bill-split.js';
import { askAi } from './ai.js';
import { translateText } from './translator.js';
import { imageToText } from './ocr.js';
import { removeBackground } from './background-remover.js';
import { textToSpeech } from './text-to-speech.js';
import { audioToText } from './audio-to-text.js';
import { pdfToImages } from './pdf-to-image.js';
import { extractVideoFrames } from './video-frames.js';
import { coinFlip } from './coinflip.js';
import { rollDice } from './dice.js';
import { chooseOption } from './choice.js';
import { sportsQuiz } from './sports-quiz.js';

export const FEATURES = Object.freeze([
  {code:'calculator',command:'calc',title:'Calculator',category:'Productivity',access:'free',usage:'Calculate arithmetic expressions.',run:calculate},
  {code:'weather',command:'weather',title:'Weather',category:'Daily Life',access:'free',usage:'Current weather by city.',run:weatherFor},
  {code:'currency',command:'convert',title:'Currency Converter',category:'Finance',access:'free',usage:'Convert indicative currency rates.',run:convertCurrency},
  {code:'qr',command:'qr',title:'QR Code Generator',category:'Productivity',access:'free',usage:'Create QR images from text or URLs.',run:qrImageUrl},
  {code:'url-shortener',command:'shorten',title:'URL Shortener',category:'Productivity',access:'free',usage:'Shorten public web links.',run:shortenUrl},
  {code:'text-stats',command:'count',title:'Text Statistics',category:'Education',access:'free',usage:'Count words, characters and reading time.',run:textStats},
  {code:'password',command:'password',title:'Password Generator',category:'Security',access:'free',usage:'Generate random passwords.',run:createPassword},
  {code:'uuid',command:'uuid',title:'UUID Generator',category:'Developer Tools',access:'free',usage:'Generate a UUID v4.',run:createUuid},
  {code:'random',command:'random',title:'Random Number',category:'Entertainment',access:'free',usage:'Generate a random number in a range.',run:randomNumber},
  {code:'coinflip',command:'coinflip',title:'Coin Flip',category:'Entertainment',access:'free',usage:'Flip a virtual coin.',run:coinFlip},
  {code:'dice',command:'dice',title:'Dice Roller',category:'Entertainment',access:'free',usage:'Roll one or more dice.',run:rollDice},
  {code:'choose',command:'choose',title:'Random Choice',category:'Entertainment',access:'free',usage:'Choose one item from a list.',run:chooseOption},
  {code:'sports-quiz',command:'sportsquiz',title:'Sports Quick Quiz',category:'Sports',access:'free',usage:'Try a random sports knowledge question.',run:sportsQuiz},
  {code:'unit',command:'unit',title:'Unit Converter',category:'Education',access:'free',usage:'Convert common length, mass and temperature units.',run:convertUnits},
  {code:'slug',command:'slug',title:'Slug Generator',category:'Developer Tools',access:'free',usage:'Create SEO-friendly slugs.',run:createSlug},
  {code:'hash',command:'hash',title:'SHA-256 Text Hash',category:'Developer Tools',access:'free',usage:'Hash text for integrity checks, not password storage.',run:hashText},
  {code:'bill-split',command:'split',title:'Bill Splitter',category:'Finance',access:'free',usage:'Split a bill and optional tip.',run:splitBill},
  {code:'ai',command:'ai',title:'AI Assistant',category:'AI',access:'starter',usage:'Ask the AI assistant.',run:askAi},
  {code:'summarize',command:'summarize',title:'AI Summarizer',category:'AI',access:'starter',usage:'Summarise text with AI.',run:(text)=>askAi(text,'summarize')},
  {code:'translate',command:'translate',title:'Language Translator',category:'Education',access:'starter',usage:'Translate text using configured LibreTranslate.',run:translateText},
  {code:'ocr',command:'ocr',title:'Image to Text (OCR)',category:'Media',access:'starter',usage:'Extract text from images using OCR.Space.',run:imageToText},
  {code:'tts',command:'tts',title:'Text to Speech',category:'Media',access:'pro',usage:'Generate speech audio using ElevenLabs.',run:textToSpeech},
  {code:'transcribe',command:'transcribe',title:'Audio to Text',category:'Media',access:'pro',usage:'Transcribe supported audio using OpenAI.',run:audioToText},
  {code:'pdf-images',command:'pdfimages',title:'PDF to Images',category:'Documents',access:'ultimate',usage:'Convert a PDF into individual page images. Requires Poppler pdftoppm.',run:pdfToImages},
  {code:'background-remover',command:'removebg',title:'Background Remover',category:'Media',access:'ultimate',usage:'Remove an image background with remove.bg.',run:removeBackground},
  {code:'video-frames',command:'frames',title:'Video Scene Screenshots',category:'Media',access:'ultimate',usage:'Extract frames at timestamps or 10-second intervals. Requires FFmpeg.',run:extractVideoFrames}
]);

export const FEATURE_BY_COMMAND = new Map(FEATURES.map(feature=>[feature.command,feature]));
export const CATEGORIES = [...new Set(FEATURES.map(feature=>feature.category))];

export function getCategoryFeatures(category) {
  return FEATURES.filter(feature=>feature.category===category);
}
