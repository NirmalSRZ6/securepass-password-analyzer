// Small, hand-curated examples for offline checks. No user input is added here.
export const commonPasswords = new Set(`
  1234 12345 123456 1234567 12345678 123456789 1234567890 987654321
  654321 111111 000000 121212 112233 123123 123321 696969 7777777
  password password1 password123 passw0rd passwd passcode p@ssword p@ssw0rd
  qwerty qwertyuiop qwerty123 qwerty1 qwe123 qweasdzxc asdf asdfgh asdfghjkl
  zxcvbnm 1q2w3e4r 1qaz2wsx 1q2w3e 123qwe abc123 abcdef abcdefgh
  admin administrator root guest user changeme default login letmein test test123
  iloveyou loveyou welcome welcome123 monkey dragon sunshine princess football
  baseball basketball superman batman michael charlie shadow master trustno1
  secret whatever computer freedom hello hello123 helloworld access solo starwars
  ninja mustang soccer hockey pokemon chocolate google samsung linkedin facebook
  correcthorsebatterystaple thisismypassword mypassword securepass
`.trim().split(/\s+/));

export const dictionary = `
  password passphrase passcode passwd pass word secret secure security private
  admin administrator access login user guest test testing default change welcome
  letmein iloveyou love lovely sweetheart forever happy smile friend friends family
  mother father brother sister baby angel princess queen king prince beautiful
  hello world good morning night light sunshine summer spring autumn winter fall
  monday tuesday wednesday thursday friday saturday sunday january february march
  april june july august september october november december birthday holiday
  christmas india cricket delhi mumbai chennai london america paris
  john james michael david sarah charlie robert jordan daniel jessica rahul
  computer internet network keyboard laptop phone mobile android apple windows
  google gmail facebook instagram twitter github email python java javascript
  hacker cyber code programming developer engineering school college student
  university education learning science technology business company office work
  coffee chocolate cookie orange banana mango pepper pizza cheese chicken bread
  monkey dragon tiger lion horse puppy kitten panda dolphin eagle butterfly
  rabbit turtle elephant spider wolf bear shark falcon phoenix shadow thunder
  rainbow flower ocean river water mountain forest garden tree green
  yellow blue purple black white silver golden pink diamond moon star cloud
  music guitar piano dance rock soccer football baseball basketball tennis
  hockey racing sport game gamer ninja superman batman spiderman pokemon matrix
  magic power master freedom trust lucky money million success winner champion
  dream random strong weak easy simple example sample common dictionary
  this very long phrase super real awesome great best first last only never
  correct battery staple quick brown jumps over lazy house home open sesame
  alpha beta gamma delta bravo root securepass
`.trim().split(/\s+/);
