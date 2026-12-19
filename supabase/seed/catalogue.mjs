// WONDERIVA sample catalogue (CAT-5). The content here is original, written for this project, or a new retelling
// of a work in the public domain (Aesop's fables, traditional nursery rhymes of before 1930), and all of it is
// flagged is_sample=true. `access: 'premium'` marks what is part of the subscription (default: free). Non-English translations are machine-quality drafts and need native-speaker
// review before launch (see specs/07-governance/risk-register.md R-04).

export const languages = [
  ['en', 'English', 'English', 'ltr', 1],
  ['ta', 'தமிழ்', 'Tamil', 'ltr', 2],
  ['ml', 'മലയാളം', 'Malayalam', 'ltr', 3],
  ['hi', 'हिन्दी', 'Hindi', 'ltr', 4],
  ['ar', 'العربية', 'Arabic', 'rtl', 5],
  ['es', 'Español', 'Spanish', 'ltr', 6],
  ['fr', 'Français', 'French', 'ltr', 7],
  ['ja', '日本語', 'Japanese', 'ltr', 8],
  ['zh', '中文', 'Chinese', 'ltr', 9],
]

export const countries = [
  ['IN', 'India', 'asia', 20.6, 78.9],
  ['JP', 'Japan', 'asia', 36.2, 138.3],
  ['CN', 'China', 'asia', 35.9, 104.2],
  ['EG', 'Egypt', 'africa', 26.8, 30.8],
  ['KE', 'Kenya', 'africa', -0.0, 37.9],
  ['ES', 'Spain', 'europe', 40.5, -3.7],
  ['FR', 'France', 'europe', 46.2, 2.2],
  ['MX', 'Mexico', 'americas', 23.6, -102.5],
  ['BR', 'Brazil', 'americas', -14.2, -51.9],
  ['PE', 'Peru', 'americas', -9.2, -75.0],
  ['AU', 'Australia', 'oceania', -25.3, 133.8],
  ['IS', 'Iceland', 'europe', 64.9, -19.0],
]

export const cultures = [
  ['tamil', 'Tamil', 'IN'], ['malayali', 'Malayali', 'IN'], ['hindustani', 'Hindi-speaking North India', 'IN'],
  ['japanese', 'Japanese', 'JP'], ['han-chinese', 'Han Chinese', 'CN'], ['arab', 'Arab', 'EG'],
  ['maasai', 'Maasai', 'KE'], ['castilian', 'Spanish', 'ES'], ['french', 'French', 'FR'],
  ['mexican', 'Mexican', 'MX'], ['brazilian', 'Brazilian', 'BR'], ['quechua', 'Quechua', 'PE'],
  ['aboriginal-australian', 'Aboriginal Australian', 'AU'], ['icelandic', 'Icelandic', 'IS'],
]

// [slug, content_type, en name]
export const categories = [
  ['fairy-tales', 'story', 'Fairy tales'], ['animal-tales', 'story', 'Animal tales'], ['bedtime-stories', 'story', 'Bedtime stories'],
  ['lullabies', 'song', 'Lullabies'], ['rhymes', 'song', 'Rhymes & action songs'], ['folk-songs', 'song', 'Folk songs'],
  ['puzzle-games', 'game', 'Puzzles'], ['memory-games', 'game', 'Memory & focus'],
  ['countries', 'discovery', 'Countries'], ['nature', 'discovery', 'Nature & animals'], ['space-science', 'discovery', 'Space & science'], ['festivals', 'discovery', 'Festivals & traditions'],
  ['drawing', 'activity', 'Draw & colour'], ['crafts', 'activity', 'Crafts & challenges'],
  ['traditional-games', 'memory', 'Traditional games'], ['toys-and-school', 'memory', 'Toys & school days'], ['grandparents', 'memory', "Grandparents' stories"],
]

export const topics = ['animals', 'friendship', 'kindness', 'courage', 'nature', 'family', 'sea', 'sky', 'music', 'numbers', 'colours', 'food', 'seasons', 'home']

// Story page lists: [{text}]. `tr` maps language → {t: title, d: description, body}
// Songs: body = {lyrics:[...], melody:{tempo, notes:[[midi, beats]...]}}
const twinkle = [[60,1],[60,1],[67,1],[67,1],[69,1],[69,1],[67,2],[65,1],[65,1],[64,1],[64,1],[62,1],[62,1],[60,2]]
const lullaby = [[64,1.5],[62,.5],[60,1],[62,1],[64,1],[64,1],[64,2],[62,1],[62,1],[62,2],[64,1],[67,1],[67,2]]
const march = [[60,.5],[64,.5],[67,1],[72,1],[67,.5],[64,.5],[60,2],[62,.5],[65,.5],[69,1],[74,1],[69,.5],[65,.5],[62,2]]
const pent = [[60,1],[62,1],[64,1],[67,1],[69,1],[67,1],[64,1],[62,1],[60,2]]

export const items = [
  // ───── stories ─────
  { slug: 'the-moon-and-the-little-fox', type: 'story', cat: 'bedtime-stories', lang: 'en', country: 'IS', culture: 'icelandic', age: [3, 7], dur: 240, featured: true, topics: ['animals', 'sky', 'friendship'], emoji: '🦊', hue: 230,
    tr: {
      en: { t: 'The Moon and the Little Fox', d: 'A little fox wants to touch the moon, and learns that some wonders are best shared.', pages: [
        'High on a snowy hill lived a little fox named Pip. Every night, Pip looked up at the big round moon.',
        '"I wish I could touch you," said Pip. So Pip climbed the tallest hill, but the moon was still far away.',
        'An owl hooted, "The moon is shining on the lake too. Look down, not up!" Pip looked and saw a silver moon floating in the water.',
        'Pip touched the water gently. Ripples made the moon dance. Pip laughed and laughed.',
        'From then on, Pip and the owl watched the moon together every night. Sharing made the night feel warm.'] },
      es: { t: 'La luna y el zorrito', d: 'Un zorrito quiere tocar la luna y aprende que algunas maravillas se comparten.', pages: [
        'En una colina nevada vivía un zorrito llamado Pip. Cada noche miraba la gran luna redonda.',
        '"Quisiera tocarte", dijo Pip. Subió a la colina más alta, pero la luna seguía lejos.',
        'Un búho dijo: "La luna también brilla en el lago. ¡Mira hacia abajo!" Pip vio una luna plateada en el agua.',
        'Pip tocó el agua con suavidad. Las ondas hicieron bailar la luna. Pip se rio mucho.',
        'Desde entonces, Pip y el búho miran juntos la luna cada noche.'] },
      ja: { t: 'お月さまと子ぎつね', d: '月にさわりたい子ぎつねが、すてきなものは分け合うともっと素敵だと知ります。', pages: [
        '雪の丘に、ピップという子ぎつねが住んでいました。毎晩、大きな丸い月を見上げていました。',
        '「さわってみたいな」とピップは言って、一番高い丘に登りましたが、月はまだ遠くにありました。',
        'ふくろうが言いました。「湖にも月が光っているよ。下を見てごらん。」水の中に銀色の月が浮かんでいました。',
        'ピップがそっと水にさわると、波紋で月がおどりました。ピップは大笑いしました。',
        'それからピップとふくろうは、毎晩いっしょに月を眺めました。'] },
    } },
  { slug: 'the-crow-and-the-clever-pot', type: 'story', cat: 'animal-tales', lang: 'ta', country: 'IN', culture: 'tamil', age: [4, 8], dur: 180, featured: true, topics: ['animals', 'courage', 'nature'], emoji: '🐦', hue: 40,
    tr: {
      ta: { t: 'காகமும் புத்திசாலிப் பானையும்', d: 'தாகமுள்ள காகம் தன் அறிவால் தண்ணீர் குடித்த கதை.', pages: [
        'கோடைக்காலத்தில் ஒரு காகத்துக்கு மிகவும் தாகம் எடுத்தது. தண்ணீரைத் தேடி வெகுதூரம் பறந்தது.',
        'ஒரு தோட்டத்தில் ஒரு பானை இருந்தது. அதில் கொஞ்சம் தண்ணீர் மட்டுமே இருந்தது. காகத்தின் அலகு எட்டவில்லை.',
        'காகம் யோசித்தது. சின்னச் சின்னக் கற்களை ஒவ்வொன்றாகப் பானைக்குள் போட்டது.',
        'தண்ணீர் மெல்ல மேலே வந்தது. காகம் வயிறு நிறையக் குடித்தது. அறிவே பெரிய பலம்!'] },
      en: { t: 'The Crow and the Clever Pot', d: 'A thirsty crow uses its wits to reach the water in a tall pot.', pages: [
        'One hot summer, a crow was very thirsty. It flew far and wide looking for water.',
        'In a garden it found a pot with a little water at the bottom. Its beak could not reach.',
        'The crow thought and thought. Then it dropped small pebbles into the pot, one by one.',
        'The water slowly rose. The crow drank until it was full. Thinking is a great strength!'] },
      ml: { t: 'കാക്കയും ബുദ്ധിയുള്ള കുടവും', d: 'ദാഹിച്ച കാക്ക ബുദ്ധി ഉപയോഗിച്ച് വെള്ളം കുടിച്ച കഥ.', pages: [
        'ഒരു വേനൽക്കാലത്ത് ഒരു കാക്കയ്ക്ക് വല്ലാതെ ദാഹിച്ചു. അത് വെള്ളം തേടി പറന്നു.',
        'ഒരു തോട്ടത്തിൽ ഒരു കുടത്തിൽ അൽപ്പം വെള്ളം മാത്രമുണ്ടായിരുന്നു. കാക്കയുടെ ചുണ്ട് എത്തിയില്ല.',
        'കാക്ക ആലോചിച്ചു. ചെറിയ കല്ലുകൾ ഓരോന്നായി കുടത്തിലിട്ടു.',
        'വെള്ളം പതുക്കെ മുകളിലെത്തി. കാക്ക വയറുനിറയെ കുടിച്ചു.'] },
      hi: { t: 'कौआ और चतुर घड़ा', d: 'प्यासे कौए ने अपनी समझदारी से पानी पिया।', pages: [
        'गर्मी के दिनों में एक कौए को बहुत प्यास लगी। वह पानी की तलाश में दूर तक उड़ा।',
        'एक बाग़ में उसे घड़ा मिला, जिसमें थोड़ा ही पानी था। कौए की चोंच वहाँ तक नहीं पहुँची।',
        'कौए ने सोचा और छोटे-छोटे कंकड़ एक-एक करके घड़े में डाले।',
        'पानी ऊपर आ गया और कौए ने भरपेट पानी पिया।'] },
    } },
  { slug: 'the-rabbit-who-counted-stars', type: 'story', cat: 'bedtime-stories', lang: 'en', country: 'AU', culture: 'aboriginal-australian', age: [3, 6], dur: 200, topics: ['animals', 'sky', 'numbers'], emoji: '🐰', hue: 260,
    tr: {
      en: { t: 'The Rabbit Who Counted Stars', d: 'A sleepy rabbit counts the stars and falls asleep dreaming of them.', pages: [
        'Under the wide desert sky, a rabbit named Bindi could not sleep.',
        'So Bindi counted the stars. One bright star, two twinkling stars, three tiny stars.',
        'Ten, twenty, fifty... the stars were too many! Bindi yawned a big yawn.',
        'By the hundredth star, Bindi was fast asleep, dreaming of a sky full of friends.'] },
      fr: { t: 'Le lapin qui comptait les étoiles', d: 'Un lapin endormi compte les étoiles et rêve d’elles.', pages: [
        'Sous le grand ciel du désert, le lapin Bindi ne pouvait pas dormir.',
        'Alors Bindi compta les étoiles. Une étoile brillante, deux étoiles scintillantes, trois petites étoiles.',
        'Dix, vingt, cinquante… il y en avait trop ! Bindi bâilla très fort.',
        'À la centième étoile, Bindi dormait, rêvant d’un ciel plein d’amis.'] },
      zh: { t: '数星星的小兔子', d: '一只睡不着的小兔子数星星，数着数着睡着了。', pages: [
        '在辽阔的沙漠夜空下，小兔子宾迪睡不着。',
        '于是宾迪数星星：一颗亮亮的星，两颗闪闪的星，三颗小小的星。',
        '十颗、二十颗、五十颗……星星太多啦！宾迪打了个大大的哈欠。',
        '数到第一百颗，宾迪已经睡着了，梦里满天都是朋友。'] },
    } },
  { slug: 'the-boat-that-wanted-to-fly', type: 'story', cat: 'fairy-tales', lang: 'ml', country: 'IN', culture: 'malayali', age: [4, 8], dur: 260, featured: true, topics: ['sea', 'courage', 'friendship'], emoji: '⛵', hue: 190,
    tr: {
      ml: { t: 'പറക്കാൻ ആഗ്രഹിച്ച വള്ളം', d: 'കായലിലെ ഒരു ചെറിയ വള്ളത്തിന്റെ സ്വപ്നം.', pages: [
        'കേരളത്തിലെ ഒരു കായലിൽ ഒരു ചെറിയ വള്ളം ഉണ്ടായിരുന്നു. അത് എന്നും പക്ഷികളെ നോക്കി നിൽക്കും.',
        '"എനിക്കും പറക്കണം," വള്ളം പറഞ്ഞു. കൊക്ക് ചിരിച്ചു: "നീ വെള്ളത്തിന്റെ രാജാവാണ്."',
        'ഒരു ദിവസം കൊടുങ്കാറ്റ് വന്നു. വള്ളം കുട്ടികളെ സുരക്ഷിതമായി കരയിലെത്തിച്ചു.',
        'അന്ന് വള്ളത്തിന് മനസ്സിലായി: ഓരോരുത്തർക്കും അവരവരുടെ ചിറകുകളുണ്ട്.'] },
      en: { t: 'The Boat That Wanted to Fly', d: 'A small boat on the Kerala backwaters dreams of the sky.', pages: [
        'On the backwaters of Kerala lived a small boat who loved watching the birds.',
        '"I want to fly too," said the boat. A heron laughed gently: "You are the king of the water."',
        'One day a storm came. The boat carried the children safely to the shore.',
        'That day the boat understood: everyone has their own kind of wings.'] },
      ar: { t: 'القارب الذي أراد أن يطير', d: 'قارب صغير يحلم بالسماء.', pages: [
        'عاش قارب صغير على بحيرة هادئة، وكان يحب مراقبة الطيور.',
        'قال القارب: «أريد أن أطير أنا أيضاً.» فضحك طائر مالك الحزين بلطف: «أنت ملك الماء.»',
        'في يوم من الأيام جاءت عاصفة، فحمل القارب الأطفال إلى الشاطئ بأمان.',
        'يومها فهم القارب أن لكل واحد منا أجنحته الخاصة.'] },
    } },
  { slug: 'sun-and-wind', type: 'story', cat: 'fairy-tales', lang: 'hi', country: 'IN', culture: 'hindustani', age: [4, 9], dur: 150, topics: ['kindness', 'nature'], emoji: '☀️', hue: 45,
    tr: {
      hi: { t: 'सूरज और हवा', d: 'कौन ज़्यादा ताकतवर है — सूरज या हवा?', pages: [
        'एक दिन सूरज और हवा में बहस हो गई कि कौन ज़्यादा ताकतवर है।',
        'तभी एक यात्री कंबल ओढ़े आया। हवा बोली, "मैं उसका कंबल उतरवा दूँगी।"',
        'हवा ने ज़ोर लगाया, पर यात्री ने कंबल और कसकर पकड़ लिया।',
        'फिर सूरज ने नरमी से चमककर गर्मी दी, और यात्री ने खुद कंबल उतार दिया। नरमी जीत गई।'] },
      en: { t: 'The Sun and the Wind', d: 'Who is stronger, the sun or the wind? Gentleness wins.', pages: [
        'One day the sun and the wind argued about who was stronger.',
        'A traveller walked by wrapped in a blanket. "I will make him take it off," said the wind.',
        'The wind blew hard, but the traveller held his blanket tighter.',
        'Then the sun shone gently and warmly, and the traveller took the blanket off himself. Gentleness won.'] },
      ja: { t: '太陽と風', d: '太陽と風、どちらが強いか。やさしさが勝ちます。', pages: [
        'ある日、太陽と風が、どちらが強いかでけんかをしました。',
        'そこへ毛布にくるまった旅人が来ました。「あの毛布を脱がせてみせる」と風。',
        '風が強くふくほど、旅人は毛布をぎゅっとにぎりました。',
        '太陽がやさしく照らすと、旅人は自分で毛布を脱ぎました。'] },
    } },
  { slug: 'the-hummingbird-and-the-fire', type: 'story', cat: 'animal-tales', lang: 'es', country: 'PE', culture: 'quechua', age: [5, 9], dur: 170, topics: ['animals', 'courage', 'nature'], emoji: '🐦', hue: 150,
    tr: {
      es: { t: 'El colibrí y el incendio', d: 'Un pequeño colibrí hace su parte cuando el bosque está en peligro.', pages: [
        'Un día hubo fuego en el bosque. Todos los animales huyeron asustados.',
        'Solo un colibrí voló al río, tomó una gota de agua en el pico y la echó sobre el fuego.',
        'Los animales gritaron: "¡Es muy poca agua!" El colibrí respondió: "Yo hago mi parte."',
        'Al verlo, los demás animales se animaron y ayudaron. Juntos salvaron el bosque.'] },
      en: { t: 'The Hummingbird and the Fire', d: 'A tiny hummingbird does its part when the forest is in danger.', pages: [
        'One day fire broke out in the forest. All the animals ran away in fear.',
        'Only a hummingbird flew to the river, took a drop of water in its beak and dropped it on the fire.',
        '"That is far too little water!" the animals cried. "I am doing my part," said the hummingbird.',
        'Seeing this, the other animals found courage and helped. Together they saved the forest.'] },
    } },
  { slug: 'the-paper-lantern-festival', type: 'story', cat: 'fairy-tales', lang: 'zh', country: 'CN', culture: 'han-chinese', age: [4, 9], dur: 210, topics: ['family', 'friendship'], emoji: '🏮', hue: 5,
    tr: {
      zh: { t: '纸灯笼节', d: '小美和奶奶一起做灯笼，照亮整条街。', pages: [
        '元宵节快到了，小美想做一个最漂亮的灯笼。',
        '奶奶教她用红纸和竹条做灯笼。小美做得歪歪扭扭，可是她很开心。',
        '晚上，街上亮起了许多灯笼。小美的灯笼虽然歪，却最温暖。',
        '大家说：“灯笼不用完美，只要有心意。”'] },
      en: { t: 'The Paper Lantern Festival', d: 'Mei and Grandma make a lantern that lights up the street.', pages: [
        'The lantern festival was coming and Mei wanted to make the most beautiful lantern.',
        'Grandma showed her how to fold red paper onto bamboo strips. Mei’s lantern came out crooked, but she was happy.',
        'At night the street glowed with lanterns. Mei’s was crooked but the warmest of all.',
        '"A lantern does not need to be perfect," everyone said. "It needs heart."'] },
    } },
  { slug: 'the-desert-and-the-little-star', type: 'story', cat: 'bedtime-stories', lang: 'ar', country: 'EG', culture: 'arab', age: [3, 7], dur: 190, topics: ['sky', 'friendship'], emoji: '⭐', hue: 28,
    tr: {
      ar: { t: 'الصحراء والنجمة الصغيرة', d: 'نجمة صغيرة تنزل لتؤنس جملاً وحيداً.', pages: [
        'في صحراء واسعة عاش جمل صغير اسمه سالم، وكان يشعر بالوحدة كل ليلة.',
        'رأته نجمة صغيرة من السماء، فقالت: «سأضيء لك الطريق.»',
        'كل ليلة كانت النجمة تلمع فوق سالم، فلم يعد يشعر بالخوف.',
        'ومنذ ذلك اليوم عرف سالم أن الأصدقاء قد يكونون بعيدين لكنهم يظلون قريبين من القلب.'] },
      en: { t: 'The Desert and the Little Star', d: 'A little star keeps a lonely camel company.', pages: [
        'In a wide desert lived a young camel named Salim, who felt lonely every night.',
        'A little star saw him from the sky and said, "I will light your way."',
        'Every night the star twinkled above Salim, and he was no longer afraid.',
        'Salim learned that friends can be far away and still close to the heart.'] },
    } },

  // ───── stories from the public domain (Aesop's fables, in new retellings) ─────
  { slug: 'the-tortoise-and-the-hare', type: 'story', cat: 'animal-tales', lang: 'en', country: null, culture: null, age: [4, 8], dur: 200, featured: true, topics: ['animals', 'courage'], emoji: '🐢', hue: 120,
    tr: {
      en: { t: 'The Tortoise and the Hare', d: 'Aesop’s fable: slow and steady wins the race.', pages: [
        'A hare laughed at a tortoise. "You are so slow!" he said. "Let us have a race," said the tortoise.',
        'The race began. The hare ran far ahead, then lay down under a tree. "I have plenty of time for a nap," he said.',
        'The tortoise kept walking, one slow step after another. He did not stop at all.',
        'When the hare woke up, the tortoise was almost at the finish line! The hare ran as fast as he could, but it was too late.',
        'The tortoise won the race. Slow and steady wins in the end.'] },
      es: { t: 'La tortuga y la liebre', d: 'Una fábula de Esopo: despacio y con constancia se gana la carrera.', pages: [
        'Una liebre se rio de una tortuga. "¡Eres muy lenta!", dijo. "Hagamos una carrera", respondió la tortuga.',
        'Empezó la carrera. La liebre corrió muy lejos y se acostó bajo un árbol. "Tengo tiempo para una siesta", dijo.',
        'La tortuga siguió caminando, paso a paso, sin parar nunca.',
        '¡Cuando la liebre despertó, la tortuga casi llegaba a la meta! La liebre corrió con todas sus fuerzas, pero era tarde.',
        'La tortuga ganó la carrera. Despacio y con constancia se llega lejos.'] },
    } },
  { slug: 'the-lion-and-the-mouse', type: 'story', cat: 'animal-tales', lang: 'en', country: null, culture: null, age: [4, 8], dur: 200, topics: ['animals', 'kindness', 'friendship'], emoji: '🦁', hue: 40,
    tr: {
      en: { t: 'The Lion and the Mouse', d: 'Aesop’s fable: even a small friend can do a big kindness.', pages: [
        'A little mouse ran across a sleeping lion. The lion woke up and caught the mouse in his big paw.',
        '"Please let me go," squeaked the mouse. "One day I will help you." The lion laughed, but he let the mouse go.',
        'Later, the lion was caught in a hunter’s net. He roared, but he could not get free.',
        'The little mouse heard him and came running. She chewed the ropes until the net fell apart.',
        'The lion was free! "Thank you, little friend," he said. Kindness is never too small.'] },
      hi: { t: 'शेर और चूहा', d: 'ईसप की कहानी: छोटा दोस्त भी बड़ी मदद कर सकता है।', pages: [
        'एक छोटा चूहा सोते हुए शेर के ऊपर से भाग गया। शेर जाग गया और उसने चूहे को अपने बड़े पंजे में पकड़ लिया।',
        '"मुझे जाने दो," चूहा चीं-चीं करके बोला। "एक दिन मैं तुम्हारी मदद करूँगा।" शेर हँसा, पर उसने चूहे को छोड़ दिया।',
        'बाद में शेर शिकारी के जाल में फँस गया। वह दहाड़ा, पर निकल नहीं सका।',
        'छोटे चूहे ने उसकी आवाज़ सुनी और दौड़ा आया। उसने रस्सियाँ कुतर दीं और जाल टूट गया।',
        'शेर आज़ाद हो गया। "धन्यवाद, छोटे दोस्त," उसने कहा। दया कभी छोटी नहीं होती।'] },
    } },
  { slug: 'the-ant-and-the-grasshopper', access: 'premium', type: 'story', cat: 'animal-tales', lang: 'en', country: null, culture: null, age: [4, 8], dur: 200, topics: ['animals', 'seasons', 'friendship'], emoji: '🐜', hue: 90,
    tr: {
      en: { t: 'The Ant and the Grasshopper', d: 'Aesop’s fable: a little work today helps us tomorrow.', pages: [
        'All summer long, the ants worked hard, carrying seeds and grain to their home.',
        'A grasshopper sat in the sun and sang. "Why do you work so hard?" he asked. "Come and play!"',
        '"We are getting ready for winter," said the ants. The grasshopper only laughed.',
        'Winter came, cold and white. The grasshopper had no food and was very hungry.',
        'The kind ants shared their grain with him. And next summer, the grasshopper worked with them, singing as he went.'] },
      fr: { t: 'La fourmi et la cigale', d: 'Une fable d’Ésope : un peu de travail aujourd’hui nous aide demain.', pages: [
        'Tout l’été, les fourmis travaillaient dur et rapportaient des graines à la maison.',
        'Une cigale chantait au soleil. « Pourquoi travaillez-vous tant ? dit-elle. Venez jouer ! »',
        '« Nous préparons l’hiver », dirent les fourmis. La cigale se contenta de rire.',
        'L’hiver arriva, froid et blanc. La cigale n’avait rien à manger et avait très faim.',
        'Les gentilles fourmis partagèrent leur grain avec elle. L’été suivant, la cigale travailla avec elles en chantant.'] },
    } },
  { slug: 'the-fox-and-the-grapes', access: 'premium', type: 'story', cat: 'animal-tales', lang: 'en', country: null, culture: null, age: [4, 8], dur: 160, topics: ['animals', 'food', 'courage'], emoji: '🍇', hue: 290,
    tr: {
      en: { t: 'The Fox and the Grapes', d: 'Aesop’s fable: it is easy to say “who needs it?” when we cannot reach it.', pages: [
        'One hot day, a fox saw a bunch of ripe, purple grapes hanging high on a vine.',
        '"What a lovely snack!" said the fox. He jumped, but he could not reach them.',
        'He jumped again and again. He tried and tried, but the grapes stayed far above him.',
        'At last the fox walked away. "Those grapes are probably sour anyway," he said.',
        'But he knew inside that it is better to try again than to pretend we never wanted it.'] },
      ja: { t: 'きつねとぶどう', d: 'イソップのおはなし：とどかないと「いらない」と言いたくなるけれど…。', pages: [
        'あつい日、きつねは高いところに、むらさきのおいしそうなぶどうを見つけました。',
        '「おいしそうだな！」きつねはジャンプしましたが、とどきません。',
        '何度も何度もジャンプしましたが、ぶどうはずっと高いところにありました。',
        'とうとうきつねは歩き出しました。「あのぶどうは、きっとすっぱいさ」と言いました。',
        'でも、心のなかでは知っていました。ほしくなかったふりをするより、もう一度やってみるほうがいいと。'] },
    } },
  { slug: 'the-boy-who-cried-wolf', access: 'premium', type: 'story', cat: 'animal-tales', lang: 'en', country: null, culture: null, age: [5, 9], dur: 220, topics: ['animals', 'courage', 'family'], emoji: '🐺', hue: 200,
    tr: {
      en: { t: 'The Boy Who Cried Wolf', d: 'Aesop’s fable: telling the truth keeps people’s trust.', pages: [
        'A shepherd boy watched the village sheep on a hill. He was bored and thought of a trick.',
        '"Wolf! Wolf!" he shouted. The villagers ran up the hill, but there was no wolf. The boy laughed.',
        'He did it again. Again the villagers ran, and again there was no wolf.',
        'Then a real wolf came. "Wolf! Wolf!" cried the boy. But this time, nobody came.',
        'The boy learned that people do not believe someone who does not tell the truth, even when he finally does.'] },
      zh: { t: '喊“狼来了”的男孩', d: '伊索寓言：说真话，别人才会信任我们。', pages: [
        '一个牧羊的男孩在山坡上看着村里的羊。他觉得很无聊，想出了一个恶作剧。',
        '“狼来了！狼来了！”他大喊。村民们跑上山，可是根本没有狼。男孩哈哈大笑。',
        '他又喊了一次。村民们又跑上山，还是没有狼。',
        '后来真的有一只狼来了。男孩大喊：“狼来了！狼来了！”可是这一次，没有人来。',
        '男孩明白了：一个人说话不诚实，即使说了真话，别人也不会相信。'] },
    } },

  // ───── songs ─────
  { slug: 'little-star-lullaby', type: 'song', cat: 'lullabies', lang: 'en', country: 'FR', culture: 'french', age: [0, 5], dur: 40, featured: true, topics: ['sky', 'music'], emoji: '🌟', hue: 250,
    tr: { en: { t: 'Little Star Lullaby', d: 'An original gentle lullaby about a star that watches over you.', lyrics: ['Little star up in the sky,', 'Watch me as the clouds go by,', 'Shine your light so soft and low,', 'Help my sleepy dreams to grow.'], melody: { tempo: 80, notes: twinkle } },
          fr: { t: 'Berceuse de la petite étoile', d: 'Une berceuse douce sur une étoile qui veille sur toi.', lyrics: ['Petite étoile dans le ciel,', 'Veille sur moi, douce et belle,', 'Brille d’une lumière tendre,', 'Pour mes rêves à entendre.'], melody: { tempo: 80, notes: twinkle } } } },
  { slug: 'the-rain-is-dancing', type: 'song', cat: 'rhymes', lang: 'en', country: 'KE', culture: 'maasai', age: [2, 7], dur: 35, topics: ['nature', 'music', 'seasons'], emoji: '🌧️', hue: 200,
    tr: { en: { t: 'The Rain Is Dancing', d: 'An action song: tap, tap, splash!', lyrics: ['Tap, tap, tap, the rain says hello,', 'Splash, splash, splash, on the puddles below,', 'Stamp your feet and clap your hands,', 'The rain is dancing across the lands!'], melody: { tempo: 110, notes: march } },
          es: { t: 'La lluvia baila', d: 'Una canción con movimientos: ¡pum, pum, chap!', lyrics: ['Tap, tap, tap, la lluvia viene a saludar,', 'Chap, chap, chap, a los charcos va a saltar,', 'Mueve los pies y aplaude fuerte,', 'La lluvia baila, ¡qué alegre suerte!'], melody: { tempo: 110, notes: march } } } },
  { slug: 'nila-nila-odi-va', type: 'song', cat: 'rhymes', lang: 'ta', country: 'IN', culture: 'tamil', age: [1, 6], dur: 30, featured: true, topics: ['sky', 'music', 'family'], emoji: '🌙', hue: 55,
    tr: { ta: { t: 'நிலா நிலா ஓடி வா', d: 'நிலவை அழைக்கும் இனிய தாலாட்டு பாணிப் பாடல் (புதிய வரிகள்).', lyrics: ['நிலா நிலா ஓடி வா,', 'நீல வானில் ஆடி வா,', 'குட்டிக் குழந்தை சிரிக்குது,', 'கூடப் பாட வா வா வா.'], melody: { tempo: 90, notes: pent } },
          en: { t: 'Come, Moon, Come Running', d: 'A sweet song calling the moon to play (new lyrics).', lyrics: ['Moon, oh moon, come running down,', 'Dance across the sky-blue gown,', 'Little baby laughs with glee,', 'Come and sing along with me.'], melody: { tempo: 90, notes: pent } },
          ml: { t: 'അമ്പിളി വാ വാ', d: 'അമ്പിളിയെ വിളിക്കുന്ന മധുരഗാനം.', lyrics: ['അമ്പിളി അമ്പിളി ഓടി വാ,', 'വാനിൽ നിന്നും ഇറങ്ങി വാ,', 'കുഞ്ഞിക്കണ്ണൻ ചിരിക്കുന്നു,', 'ഒപ്പം പാടാൻ വാ വാ വാ.'], melody: { tempo: 90, notes: pent } } } },
  { slug: 'sakura-breeze', type: 'song', cat: 'folk-songs', lang: 'ja', country: 'JP', culture: 'japanese', age: [2, 8], dur: 38, topics: ['seasons', 'nature', 'music'], emoji: '🌸', hue: 330,
    tr: { ja: { t: 'さくらのそよ風', d: '春のさくらをうたう、やさしい歌（新しい歌詞）。', lyrics: ['さくら さくら ひらひら', 'そよ風にのって おどる', 'はるが きたよ ふわり', 'みんなで わらおう'], melody: { tempo: 76, notes: pent } },
          en: { t: 'Cherry Blossom Breeze', d: 'A gentle spring song about falling blossoms (new lyrics).', lyrics: ['Blossoms, blossoms, floating down,', 'Dancing on the breeze,', 'Spring has come to every town,', 'Let us laugh with ease.'], melody: { tempo: 76, notes: pent } } } },
  { slug: 'banana-boat-morning', type: 'song', cat: 'folk-songs', lang: 'es', country: 'MX', culture: 'mexican', age: [3, 9], dur: 36, topics: ['food', 'music', 'sea'], emoji: '🍌', hue: 52,
    tr: { es: { t: 'Mañana de plátanos', d: 'Una canción alegre sobre la fruta de la mañana.', lyrics: ['Buenos días, sol brillante,', 'Plátano amarillo y gigante,', 'Palmas, palmas, a cantar,', 'Que la mañana va a empezar.'], melody: { tempo: 120, notes: march } },
          en: { t: 'Banana Morning', d: 'A cheerful song about morning fruit.', lyrics: ['Good morning, sun so bright,', 'Yellow bananas, what a sight,', 'Clap, clap, clap and sing along,', 'Morning starts with a happy song.'], melody: { tempo: 120, notes: march } } } },
  { slug: 'ammaa-thaalattu', type: 'song', cat: 'lullabies', lang: 'ml', country: 'IN', culture: 'malayali', age: [0, 4], dur: 42, topics: ['family', 'music'], emoji: '🪷', hue: 320,
    tr: { ml: { t: 'അമ്മയുടെ താരാട്ട്', d: 'ഉറങ്ങാൻ ഒരു മൃദുവായ താരാട്ട് (പുതിയ വരികൾ).', lyrics: ['ഉറങ്ങു ഉറങ്ങു കുഞ്ഞേ,', 'നിലാവു പെയ്യുന്നു മെല്ലെ,', 'അമ്മയുണ്ട് കൂടെ കൂടെ,', 'സ്വപ്നം കാണൂ പൊന്നേ.'], melody: { tempo: 70, notes: lullaby } },
          en: { t: 'Mother’s Lullaby', d: 'A soft lullaby for sleepy eyes (new lyrics).', lyrics: ['Sleep, sleep, little one,', 'Moonlight falls so softly,', 'I am here beside you,', 'Dream, my golden one.'], melody: { tempo: 70, notes: lullaby } } } },
  { slug: 'six-little-ducks-count', type: 'song', cat: 'rhymes', lang: 'en', country: 'BR', culture: 'brazilian', age: [2, 6], dur: 34, topics: ['animals', 'numbers', 'music'], emoji: '🦆', hue: 140,
    tr: { en: { t: 'Five Little Ducks Count', d: 'Count the ducks as they waddle to the pond.', lyrics: ['One duck, two ducks, waddle to the pond,', 'Three ducks, four ducks, quack along,', 'Five ducks splash, splash, splash,', 'Count them all, and then we dash!'], melody: { tempo: 120, notes: march } },
          hi: { t: 'पाँच बत्तख़ें गिनो', d: 'तालाब की ओर जाती बत्तख़ों को गिनो।', lyrics: ['एक बत्तख़, दो बत्तख़, चली तालाब की ओर,', 'तीन बत्तख़, चार बत्तख़, क्वैक क्वैक का शोर,', 'पाँच बत्तख़ें छप-छप-छप,', 'गिनो सबको, फिर हम भागें झटपट!'], melody: { tempo: 120, notes: march } } } },
  // ───── songs from the public domain (traditional nursery rhymes) ─────
  { slug: 'twinkle-twinkle-little-star', type: 'song', cat: 'lullabies', lang: 'en', country: null, culture: null, age: [0, 6], dur: 45, featured: true, topics: ['sky', 'music'], emoji: '⭐', hue: 245,
    tr: { en: { t: 'Twinkle, Twinkle, Little Star', d: 'The classic lullaby, from a poem of 1806.', lyrics: ['Twinkle, twinkle, little star,', 'How I wonder what you are!', 'Up above the world so high,', 'Like a diamond in the sky.', 'Twinkle, twinkle, little star,', 'How I wonder what you are!'], melody: { tempo: 80, notes: twinkle } },
          es: { t: 'Brilla, brilla, estrellita', d: 'La nana clásica, en español.', lyrics: ['Brilla, brilla, estrellita,', '¿Qué serás? Me lo pregunto.', 'Sobre el mundo, tan arriba,', 'Como un diamante en el cielo.', 'Brilla, brilla, estrellita,', '¿Qué serás? Me lo pregunto.'], melody: { tempo: 80, notes: twinkle } } } },
  { slug: 'mary-had-a-little-lamb', access: 'premium', type: 'song', cat: 'rhymes', lang: 'en', country: null, culture: null, age: [1, 7], dur: 40, topics: ['animals', 'friendship', 'music'], emoji: '🐑', hue: 150,
    tr: { en: { t: 'Mary Had a Little Lamb', d: 'A rhyme from 1830 about a lamb that followed Mary everywhere.', lyrics: ['Mary had a little lamb,', 'Little lamb, little lamb,', 'Mary had a little lamb,', 'Its fleece was white as snow.', 'And everywhere that Mary went,', 'Mary went, Mary went,', 'Everywhere that Mary went,', 'The lamb was sure to go.'], melody: { tempo: 96, notes: [[64,1],[62,1],[60,1],[62,1],[64,1],[64,1],[64,2],[62,1],[62,1],[62,2],[64,1],[67,1],[67,2]] } },
          fr: { t: 'Marie avait un petit agneau', d: 'Une comptine sur un agneau qui suivait Marie partout.', lyrics: ['Marie avait un petit agneau,', 'Petit agneau, petit agneau,', 'Marie avait un petit agneau,', 'Blanc comme la neige.', 'Partout où Marie allait,', 'Marie allait, Marie allait,', 'Partout où Marie allait,', 'L’agneau la suivait.'], melody: { tempo: 96, notes: [[64,1],[62,1],[60,1],[62,1],[64,1],[64,1],[64,2],[62,1],[62,1],[62,2],[64,1],[67,1],[67,2]] } } } },
  { slug: 'row-row-row-your-boat', access: 'premium', type: 'song', cat: 'rhymes', lang: 'en', country: null, culture: null, age: [1, 7], dur: 35, topics: ['sea', 'music', 'friendship'], emoji: '🚣', hue: 195,
    tr: { en: { t: 'Row, Row, Row Your Boat', d: 'A gentle rowing song from 1852.', lyrics: ['Row, row, row your boat,', 'Gently down the stream.', 'Merrily, merrily, merrily, merrily,', 'Life is but a dream.'], melody: { tempo: 90, notes: [[60,1.5],[60,1.5],[60,1],[62,.5],[64,2],[64,1],[62,.5],[64,1],[65,.5],[67,3]] } },
          hi: { t: 'नाव चलाओ, नाव चलाओ', d: 'धारा में धीरे-धीरे नाव चलाने वाला पुराना गीत।', lyrics: ['नाव चलाओ, नाव चलाओ,', 'धीरे-धीरे धारा में।', 'हँसते-गाते, हँसते-गाते,', 'जीवन है एक सपना।'], melody: { tempo: 90, notes: [[60,1.5],[60,1.5],[60,1],[62,.5],[64,2],[64,1],[62,.5],[64,1],[65,.5],[67,3]] } } } },
  { slug: 'baa-baa-black-sheep', access: 'premium', type: 'song', cat: 'rhymes', lang: 'en', country: null, culture: null, age: [1, 7], dur: 40, topics: ['animals', 'kindness', 'music'], emoji: '🐏', hue: 30,
    tr: { en: { t: 'Baa, Baa, Black Sheep', d: 'A rhyme of sharing, over two hundred years old.', lyrics: ['Baa, baa, black sheep, have you any wool?', 'Yes sir, yes sir, three bags full.', 'One for the master, and one for the dame,', 'And one for the little boy who lives down the lane.'], melody: { tempo: 80, notes: twinkle } },
          fr: { t: 'Bê, bê, mouton noir', d: 'Une comptine de partage, vieille de plus de deux cents ans.', lyrics: ['Bê, bê, mouton noir, as-tu de la laine ?', 'Oui monsieur, oui monsieur, trois sacs pleins.', 'Un pour le maître, un pour la dame,', 'Et un pour le petit garçon qui habite au bout du chemin.'], melody: { tempo: 80, notes: twinkle } } } },

  // ───── games (playable kinds) ─────
  { slug: 'animal-memory-match', type: 'game', cat: 'memory-games', lang: 'en', country: null, age: [3, 9], dur: 180, featured: true, game_kind: 'memory', topics: ['animals'], emoji: '🐼', hue: 150,
    tr: { en: { t: 'Animal Memory Match', d: 'Flip the cards and find the matching animal pairs.', instructions: ['Tap a card to flip it.', 'Find its matching pair.', 'Match all pairs to win.'], config: { pairs: ['🐼', '🦁', '🐘', '🦒', '🐧', '🐢'] } },
          ta: { t: 'விலங்கு நினைவு ஜோடி', d: 'அட்டைகளைத் திருப்பி ஒரே மாதிரியான விலங்குகளைக் கண்டுபிடி.', instructions: ['அட்டையைத் தொடு.', 'அதற்கான ஜோடியைக் கண்டுபிடி.', 'எல்லா ஜோடிகளையும் பொருத்தினால் வெற்றி!'], config: { pairs: ['🐼', '🦁', '🐘', '🦒', '🐧', '🐢'] } },
          ar: { t: 'لعبة ذاكرة الحيوانات', d: 'اقلب البطاقات وابحث عن أزواج الحيوانات المتشابهة.', instructions: ['المس بطاقة لتقلبها.', 'ابحث عن زوجها.', 'طابق كل الأزواج لتفوز.'], config: { pairs: ['🐼', '🦁', '🐘', '🦒', '🐧', '🐢'] } } } },
  { slug: 'fruit-memory-match', type: 'game', cat: 'memory-games', lang: 'en', country: null, age: [3, 7], dur: 120, game_kind: 'memory', topics: ['food'], emoji: '🍓', hue: 350,
    tr: { en: { t: 'Fruit Memory Match', d: 'An easier match game with four fruit pairs.', instructions: ['Tap a card to flip it.', 'Find the matching fruit.'], config: { pairs: ['🍎', '🍌', '🍇', '🍊'] } },
          es: { t: 'Memoria de frutas', d: 'Un juego fácil con cuatro pares de frutas.', instructions: ['Toca una carta para girarla.', 'Encuentra la fruta igual.'], config: { pairs: ['🍎', '🍌', '🍇', '🍊'] } } } },
  { slug: 'colour-sequence-echo', type: 'game', cat: 'puzzle-games', lang: 'en', country: null, age: [4, 10], dur: 150, game_kind: 'sequence', topics: ['colours', 'music'], emoji: '🎨', hue: 280,
    tr: { en: { t: 'Colour Echo', d: 'Watch the colours light up, then repeat the pattern.', instructions: ['Watch the colours light up.', 'Tap them in the same order.', 'Each round adds one more colour.'], config: { buttons: ['🔴', '🟡', '🟢', '🔵'], target: 5 } },
          ja: { t: 'いろいろエコー', d: '光る色を見て、同じ順番にタッチしよう。', instructions: ['光る色をよく見よう。', '同じ順番でタッチしよう。', 'ラウンドごとに色が1つ増えるよ。'], config: { buttons: ['🔴', '🟡', '🟢', '🔵'], target: 5 } } } },
  { slug: 'count-the-fireflies', type: 'game', cat: 'puzzle-games', lang: 'en', country: null, age: [3, 7], dur: 120, game_kind: 'counting', topics: ['numbers', 'nature'], emoji: '✨', hue: 90,
    tr: { en: { t: 'Count the Fireflies', d: 'Count the fireflies in the garden and choose the right number.', instructions: ['Look at the fireflies.', 'Count them.', 'Tap the correct number.'], config: { icon: '✨', rounds: 5, max: 9 } },
          zh: { t: '数萤火虫', d: '数一数花园里的萤火虫，选出正确的数字。', instructions: ['看看萤火虫。', '数一数。', '点出正确的数字。'], config: { icon: '✨', rounds: 5, max: 9 } },
          ml: { t: 'മിന്നാമിനുങ്ങുകളെ എണ്ണൂ', d: 'തോട്ടത്തിലെ മിന്നാമിനുങ്ങുകളെ എണ്ണി ശരിയായ അക്കം തിരഞ്ഞെടുക്കൂ.', instructions: ['മിന്നാമിനുങ്ങുകളെ നോക്കൂ.', 'എണ്ണൂ.', 'ശരിയായ അക്കം തൊടൂ.'], config: { icon: '✨', rounds: 5, max: 9 } } } },
  { slug: 'star-counting-sky', type: 'game', cat: 'puzzle-games', lang: 'en', country: null, age: [5, 10], dur: 150, game_kind: 'counting', topics: ['numbers', 'sky'], emoji: '🌌', hue: 245,
    tr: { en: { t: 'Star Counting Sky', d: 'A harder counting game with up to twelve stars.', instructions: ['Count the stars.', 'Tap the right number.'], config: { icon: '⭐', rounds: 6, max: 12 } },
          hi: { t: 'तारे गिनो', d: 'बारह तारों तक गिनने वाला थोड़ा कठिन खेल।', instructions: ['तारे गिनो।', 'सही संख्या दबाओ।'], config: { icon: '⭐', rounds: 6, max: 12 } } } },

  // ───── discoveries ─────
  { slug: 'discover-japan', type: 'discovery', cat: 'countries', lang: 'en', country: 'JP', culture: 'japanese', age: [4, 10], dur: 240, featured: true, topics: ['food', 'seasons', 'family'], emoji: '🗾', hue: 350,
    tr: { en: { t: 'Discover Japan', d: 'An island country with cherry blossoms, bullet trains and origami.', facts: ['Japan is made of thousands of islands.', 'Children in Japan help clean their own classrooms.', 'Origami is the art of folding paper into shapes.', 'Cherry blossoms bloom in spring and people picnic under them.'] },
          ja: { t: '日本をたんけん', d: 'さくら、新幹線、おりがみのある島の国。', facts: ['日本は数千の島でできています。', '日本の子どもたちは自分の教室をそうじします。', 'おりがみは紙をおって形を作る芸術です。', '春にはさくらが咲き、人々はその下でお花見をします。'] } } },
  { slug: 'discover-kenya', type: 'discovery', cat: 'countries', lang: 'en', country: 'KE', culture: 'maasai', age: [4, 10], dur: 240, topics: ['animals', 'nature', 'family'], emoji: '🦒', hue: 35,
    tr: { en: { t: 'Discover Kenya', d: 'Savannas, giraffes and a great migration of animals.', facts: ['Kenya sits on the equator.', 'Every year millions of wildebeest travel across the plains.', 'Swahili is one of its national languages.', 'Many families share meals of ugali and vegetables.'] },
          fr: { t: 'Découvre le Kenya', d: 'Des savanes, des girafes et une grande migration d’animaux.', facts: ['Le Kenya est traversé par l’équateur.', 'Chaque année, des millions de gnous traversent les plaines.', 'Le swahili est l’une de ses langues nationales.', 'Beaucoup de familles partagent de l’ugali avec des légumes.'] } } },
  { slug: 'discover-peru', type: 'discovery', cat: 'countries', lang: 'es', country: 'PE', culture: 'quechua', age: [5, 10], dur: 240, topics: ['nature', 'animals', 'food'], emoji: '🦙', hue: 20,
    tr: { es: { t: 'Descubre el Perú', d: 'Montañas, llamas y la ciudad de Machu Picchu.', facts: ['Los Andes cruzan todo el Perú.', 'Las llamas ayudan a llevar cargas en las montañas.', 'El quechua se habla desde hace siglos.', 'Hay más de tres mil clases de papa.'] },
          en: { t: 'Discover Peru', d: 'Mountains, llamas and the city of Machu Picchu.', facts: ['The Andes mountains run through Peru.', 'Llamas help carry loads in the mountains.', 'Quechua has been spoken for centuries.', 'There are more than three thousand kinds of potato.'] } } },
  { slug: 'discover-egypt', type: 'discovery', cat: 'countries', lang: 'ar', country: 'EG', culture: 'arab', age: [5, 10], dur: 240, topics: ['sky', 'family', 'food'], emoji: '🏜️', hue: 38,
    tr: { ar: { t: 'اكتشف مصر', d: 'أهرامات ونهر النيل وحكايات قديمة.', facts: ['يمر نهر النيل بأرض مصر منذ آلاف السنين.', 'بُنيت الأهرامات قبل أكثر من أربعة آلاف عام.', 'كان القدماء يكتبون بالصور التي تسمى الهيروغليفية.', 'يحب الأطفال الاحتفال برمضان والأعياد مع عائلاتهم.'] },
          en: { t: 'Discover Egypt', d: 'Pyramids, the River Nile and ancient tales.', facts: ['The River Nile has flowed through Egypt for thousands of years.', 'The pyramids were built more than four thousand years ago.', 'Ancient Egyptians wrote with picture symbols called hieroglyphs.', 'Families gather together for festivals.'] } } },
  { slug: 'discover-brazil-rainforest', type: 'discovery', cat: 'nature', lang: 'en', country: 'BR', culture: 'brazilian', age: [4, 10], dur: 220, topics: ['animals', 'nature'], emoji: '🦜', hue: 130,
    tr: { en: { t: 'Amazon Rainforest Wonders', d: 'Meet the parrots, sloths and rivers of the Amazon.', facts: ['The Amazon is the largest rainforest on Earth.', 'Sloths move slowly to save energy.', 'Thousands of kinds of butterflies live there.', 'Trees help make the air we breathe.'] },
          fr: { t: 'Merveilles de l’Amazonie', d: 'Rencontre perroquets, paresseux et fleuves de l’Amazonie.', facts: ['L’Amazonie est la plus grande forêt tropicale du monde.', 'Les paresseux bougent lentement pour économiser leur énergie.', 'Des milliers de papillons y vivent.', 'Les arbres aident à fabriquer l’air que nous respirons.'] } } },
  { slug: 'why-the-moon-changes-shape', type: 'discovery', cat: 'space-science', lang: 'en', country: null, age: [5, 10], dur: 180, topics: ['sky'], emoji: '🌗', hue: 235,
    tr: { en: { t: 'Why Does the Moon Change Shape?', d: 'The moon does not really change — we see different parts lit by the sun.', facts: ['The moon does not make its own light.', 'It reflects sunlight.', 'As it travels around Earth, we see more or less of its bright side.', 'It takes about 29 days to go from full moon to full moon.'] },
          zh: { t: '月亮为什么会变形？', d: '月亮其实没有变，是我们看到被阳光照亮的部分不同。', facts: ['月亮自己不会发光。', '它反射太阳的光。', '月亮绕着地球转，我们看到的亮面时多时少。', '从满月到下一次满月大约要29天。'] } } },
  { slug: 'festival-of-lights-around-the-world', type: 'discovery', cat: 'festivals', lang: 'en', country: 'IN', culture: 'hindustani', age: [4, 10], dur: 230, featured: true, topics: ['family', 'food'], emoji: '🪔', hue: 30,
    tr: { en: { t: 'Festivals of Light Around the World', d: 'Lanterns, lamps and candles brighten many cultures’ celebrations.', facts: ['Many cultures celebrate with light: lamps, lanterns and candles.', 'In China the Lantern Festival ends the new-year celebrations.', 'In India families light small clay lamps called diyas.', 'Light reminds us of hope and togetherness.'] },
          hi: { t: 'दुनिया भर के रोशनी के त्योहार', d: 'दीये, लालटेन और मोमबत्तियाँ कई संस्कृतियों के त्योहारों को रोशन करती हैं।', facts: ['कई संस्कृतियाँ दीयों, लालटेनों और मोमबत्तियों से त्योहार मनाती हैं।', 'चीन में लालटेन उत्सव नए साल के जश्न को पूरा करता है।', 'भारत में परिवार मिट्टी के छोटे दीये जलाते हैं।', 'रोशनी हमें उम्मीद और साथ की याद दिलाती है।'] } } },
  { slug: 'life-in-the-ocean', type: 'discovery', cat: 'nature', lang: 'en', country: 'AU', culture: 'aboriginal-australian', age: [3, 8], dur: 200, topics: ['sea', 'animals'], emoji: '🐠', hue: 195,
    tr: { en: { t: 'Life in the Ocean', d: 'Fish, turtles and coral reefs full of colour.', facts: ['Coral reefs are built by tiny animals called polyps.', 'Sea turtles can travel thousands of kilometres.', 'Fish come in almost every colour.', 'The ocean covers most of our planet.'] },
          es: { t: 'La vida en el océano', d: 'Peces, tortugas y arrecifes llenos de color.', facts: ['Los arrecifes de coral los construyen animales diminutos llamados pólipos.', 'Las tortugas marinas viajan miles de kilómetros.', 'Hay peces de casi todos los colores.', 'El océano cubre la mayor parte de nuestro planeta.'] } } },

  // ───── activities ─────
  { slug: 'draw-your-dream-animal', type: 'activity', cat: 'drawing', lang: 'en', country: null, age: [3, 10], dur: 600, featured: true, topics: ['animals', 'colours'], emoji: '🖍️', hue: 300,
    tr: { en: { t: 'Draw Your Dream Animal', d: 'Use the drawing board to invent a brand-new animal.', kind: 'draw', steps: ['Pick a colour.', 'Draw the body of your animal.', 'Add wings, a tail, or horns!', 'Name your animal and save the picture.'] },
          fr: { t: 'Dessine ton animal de rêve', d: 'Invente un animal tout nouveau sur la planche à dessin.', kind: 'draw', steps: ['Choisis une couleur.', 'Dessine le corps de ton animal.', 'Ajoute des ailes, une queue ou des cornes !', 'Donne-lui un nom et enregistre ton dessin.'] } } },
  { slug: 'colour-the-rangoli', type: 'activity', cat: 'drawing', lang: 'en', country: 'IN', culture: 'tamil', age: [3, 10], dur: 480, topics: ['colours', 'family'], emoji: '🎨', hue: 15,
    tr: { en: { t: 'Colour the Kolam Pattern', d: 'Tap each shape to fill it with colour, just like a floor kolam.', kind: 'colour', steps: ['Pick a colour.', 'Tap a shape to fill it.', 'Make it as bright as you like!'] },
          ta: { t: 'கோலத்துக்கு வண்ணம் தீட்டு', d: 'ஒவ்வொரு வடிவத்தையும் தொட்டு வண்ணம் நிரப்பு.', kind: 'colour', steps: ['ஒரு நிறத்தைத் தேர்ந்தெடு.', 'வடிவத்தைத் தொட்டு நிரப்பு.', 'உனக்குப் பிடித்தபடி வண்ணமயமாக்கு!'] } } },
  { slug: 'make-a-paper-boat', type: 'activity', cat: 'crafts', lang: 'en', country: 'JP', culture: 'japanese', age: [4, 10], dur: 600, topics: ['sea', 'family'], emoji: '⛵', hue: 205,
    tr: { en: { t: 'Make a Paper Boat', d: 'A craft you can do with one sheet of paper and a grown-up.', kind: 'craft', steps: ['Take a rectangle of paper and fold it in half.', 'Fold the top corners down to meet in the middle.', 'Fold the bottom edges up on both sides.', 'Open the middle and flatten into a diamond, then fold the corners up.', 'Pull the tips apart gently and set it afloat in a bowl of water.'] },
          ja: { t: '紙のふねを作ろう', d: '紙1枚と大人といっしょにできる工作。', kind: 'craft', steps: ['長方形の紙を半分におります。', '上の角を真ん中に合わせております。', '下の端を両側で上におります。', '真ん中を開いてひし形にして、角を上におります。', '先をそっと広げて、水の入ったボウルにうかべます。'] } } },
  { slug: 'story-starter-adventure', type: 'activity', cat: 'crafts', lang: 'en', country: null, age: [5, 10], dur: 420, topics: ['courage', 'friendship'], emoji: '🧭', hue: 120,
    tr: { en: { t: 'Story Starter: The Magic Door', d: 'Spin the prompt and make up your own story out loud.', kind: 'story-starter', prompts: { who: ['a brave kitten', 'a tiny dragon', 'a robot who loves flowers', 'two best friends'], where: ['behind a magic door', 'on a floating island', 'under the sea', 'inside a giant tree'], what: ['finds a glowing key', 'meets a talking cloud', 'must share a secret', 'discovers a new colour'] }, steps: ['Press the button to get a story idea.', 'Say or draw what happens next.', 'Tell your story to a grown-up!'] },
          es: { t: 'Empieza un cuento: La puerta mágica', d: 'Gira la idea e inventa tu propio cuento en voz alta.', kind: 'story-starter', prompts: { who: ['un gatito valiente', 'un dragón diminuto', 'un robot que ama las flores', 'dos mejores amigos'], where: ['detrás de una puerta mágica', 'en una isla flotante', 'bajo el mar', 'dentro de un árbol gigante'], what: ['encuentra una llave brillante', 'conoce a una nube que habla', 'debe compartir un secreto', 'descubre un color nuevo'] }, steps: ['Pulsa el botón para obtener una idea.', 'Cuenta o dibuja lo que pasa después.', '¡Cuéntale tu cuento a una persona adulta!'] } } },
  { slug: 'nature-treasure-hunt', type: 'activity', cat: 'crafts', lang: 'en', country: null, age: [3, 9], dur: 900, topics: ['nature', 'family'], emoji: '🍃', hue: 110,
    tr: { en: { t: 'Nature Treasure Hunt', d: 'A challenge to do outside with a grown-up.', kind: 'challenge', steps: ['Find three different leaves.', 'Find something smooth and something rough.', 'Listen: how many different sounds can you hear?', 'Draw your favourite treasure.'] },
          zh: { t: '大自然寻宝', d: '和大人一起到户外完成的挑战。', kind: 'challenge', steps: ['找三片不同的叶子。', '找一样光滑的和一样粗糙的东西。', '听一听：你能听到几种不同的声音？', '画下你最喜欢的宝物。'] } } },

  // ───── childhood memories ─────
  { slug: 'kuchi-kuchi-rakamma-tag-games', type: 'memory', cat: 'traditional-games', lang: 'ta', country: 'IN', culture: 'tamil', age: [4, 12], dur: 200, featured: true, topics: ['friendship', 'family'], emoji: '🏃', hue: 25,
    tr: { ta: { t: 'கண்ணாமூச்சி, கிளித்தட்டு', d: 'தெருவில் ஆடிய பாரம்பரிய விளையாட்டுகளை நினைவுகூர்வோம்.', sections: ['கண்ணாமூச்சி: ஒருவர் கண்ணை மூடிக்கொள்ள மற்றவர்கள் ஒளிந்துகொள்வார்கள்.', 'கிளித்தட்டு: கோடுகளைத் தாண்டாமல் ஓடிப் பிடிக்கும் விளையாட்டு.', 'உங்கள் தாத்தா பாட்டியிடம் அவர்கள் ஆடிய விளையாட்டுகளைக் கேளுங்கள்.'] },
          en: { t: 'Hide-and-Seek and Kili-Thattu', d: 'Remember the traditional street games of Tamil childhoods.', sections: ['Kannamoochi: one child closes their eyes while the others hide.', 'Kili-thattu: a running game where players cannot cross the lines.', 'Ask your grandparents which games they played.'] } } },
  { slug: 'marbles-and-spinning-tops', type: 'memory', cat: 'traditional-games', lang: 'en', country: 'MX', culture: 'mexican', age: [5, 12], dur: 180, topics: ['friendship'], emoji: '🔮', hue: 270,
    tr: { en: { t: 'Marbles and Spinning Tops', d: 'Games children have played in many countries for centuries.', sections: ['Marbles: flick your marble to knock the others out of the circle.', 'Spinning tops (trompo in Mexico): wind the string and let it fly!', 'Children in Peru, India, Japan and Egypt all have their own versions.'] },
          es: { t: 'Canicas y trompos', d: 'Juegos que niñas y niños juegan desde hace siglos.', sections: ['Canicas: lanza tu canica para sacar las otras del círculo.', 'Trompo: enrolla el cordel y ¡suéltalo!', 'En muchos países hay su propia versión.'] } } },
  { slug: 'grandmas-mango-tree', type: 'memory', cat: 'grandparents', lang: 'ml', country: 'IN', culture: 'malayali', age: [4, 12], dur: 210, topics: ['family', 'food', 'seasons'], emoji: '🥭', hue: 42,
    tr: { ml: { t: 'മുത്തശ്ശിയുടെ മാവ്', d: 'മുത്തശ്ശിയുടെ വീട്ടുമുറ്റത്തെ മാവിൻ ചുവട്ടിലെ ഓർമ്മകൾ.', sections: ['വേനലവധിക്ക് ഞങ്ങൾ മുത്തശ്ശിയുടെ വീട്ടിൽ പോകും.', 'മാവിൻ ചുവട്ടിൽ മാമ്പഴം പെറുക്കും.', 'രാത്രി മുത്തശ്ശി കഥകൾ പറഞ്ഞുതരും.'] },
          en: { t: 'Grandma’s Mango Tree', d: 'Memories under a mango tree in grandma’s yard.', sections: ['In the summer holidays we visited grandma’s house.', 'We collected fallen mangoes under the tree.', 'At night grandma told us stories.'] } } },
  { slug: 'school-slate-and-chalk', type: 'memory', cat: 'toys-and-school', lang: 'en', country: 'FR', culture: 'french', age: [6, 12], dur: 170, topics: ['family'], emoji: '📓', hue: 215,
    tr: { en: { t: 'Slates, Chalk and Ink Pens', d: 'What school looked like for children long ago.', sections: ['Children once wrote on small slates with chalk and rubbed them clean with a cloth.', 'Ink pens needed dipping into a bottle after every few words.', 'Many classrooms had one big blackboard for everybody.', 'Ask a grown-up what they remember about their first day at school.'] },
          fr: { t: 'Ardoises, craie et plumes', d: 'Comment était l’école il y a longtemps.', sections: ['Autrefois, les enfants écrivaient sur de petites ardoises à la craie.', 'Les plumes devaient être trempées dans l’encrier tous les quelques mots.', 'Beaucoup de classes avaient un grand tableau noir.', 'Demande à un adulte son souvenir du premier jour d’école.'] } } },
  { slug: 'hopscotch-around-the-world', type: 'memory', cat: 'traditional-games', lang: 'en', country: 'BR', culture: 'brazilian', age: [4, 10], dur: 150, topics: ['friendship', 'numbers'], emoji: '🔢', hue: 0,
    tr: { en: { t: 'Hopscotch Around the World', d: 'Hop, skip and jump through squares numbered one to ten.', sections: ['Draw squares with chalk and number them one to ten.', 'Toss a pebble, then hop to the end and back.', 'In Brazil it is called amarelinha; in France, la marelle; in India, stapu or kith-kith.'] },
          zh: { t: '世界各地的跳房子', d: '在一到十的格子里跳一跳。', sections: ['用粉笔画格子，写上一到十。', '丢一颗小石子，然后跳到终点再跳回来。', '巴西叫 amarelinha，法国叫 la marelle，印度叫 stapu。'] } } },
  { slug: 'lullabies-from-long-ago', type: 'memory', cat: 'grandparents', lang: 'hi', country: 'IN', culture: 'hindustani', age: [3, 12], dur: 160, topics: ['family', 'music'], emoji: '🧓', hue: 300,
    tr: { hi: { t: 'पुरानी लोरियाँ', d: 'दादी-नानी की लोरियों की याद।', sections: ['पहले माँ और दादी लोरी गाकर बच्चों को सुलाती थीं।', 'हर घर की अपनी लोरी होती थी।', 'अपनी दादी या नानी से उनकी पसंदीदा लोरी सुनिए।'] },
          en: { t: 'Lullabies From Long Ago', d: 'Remembering the lullabies grandmothers sang.', sections: ['Long ago mothers and grandmothers sang children to sleep.', 'Every home had its own lullaby.', 'Ask a grandparent to sing their favourite one.'] } } },
]
