import { randomInt } from 'node:crypto';
const questions=[
  ['How many players from one team are on the field in association football?', '11'],
  ['How many points is a free throw worth in basketball?', '1'],
  ['How many rings are on the Olympic symbol?', '5'],
  ['In tennis, what score comes after 30 in a standard game?', '40'],
  ['Which sport uses a shuttlecock?', 'Badminton'],
  ['How many players are on court for one volleyball team?', '6'],
  ['What is the term for three strikes in a row in bowling?', 'Turkey'],
  ['Which country hosts the Wimbledon tennis championships?', 'United Kingdom']
];
export function sportsQuiz(){
  const [question,answer]=questions[randomInt(questions.length)];
  return `SPORTS QUICK QUIZ\n\n${question}\n\nAnswer: ${answer}`;
}
