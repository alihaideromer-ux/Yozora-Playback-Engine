(function(root,factory){'use strict';var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.YozoraOfficialYoutubeCatalogue=api;})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){'use strict';
var VIDEO_ID='1AQtGDYVs7k';
var SOURCE_URL='https://www.youtube.com/watch?v='+VIDEO_ID;
var chapters=[
  {
    "episode": 1,
    "title": "Operation Strix",
    "startSeconds": 0,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 1
  },
  {
    "episode": 2,
    "title": "Secure a Wife",
    "startSeconds": 1450,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 2
  },
  {
    "episode": 3,
    "title": "Prepare for the Entrance Exam",
    "startSeconds": 2900,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 3
  },
  {
    "episode": 4,
    "title": "An Interview at a Prestigious School",
    "startSeconds": 4350,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 4
  },
  {
    "episode": 5,
    "title": "Pass or Fail?",
    "startSeconds": 5800,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 5
  },
  {
    "episode": 6,
    "title": "The Friendship Scheme",
    "startSeconds": 7250,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 6
  },
  {
    "episode": 7,
    "title": "Target: The Second Son",
    "startSeconds": 8700,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 7
  },
  {
    "episode": 8,
    "title": "The Counter-Secret Police Cover Operation",
    "startSeconds": 10150,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 8
  },
  {
    "episode": 9,
    "title": "Show Off How in Love You Are",
    "startSeconds": 11600,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 9
  },
  {
    "episode": 10,
    "title": "The Great Dodgeball Plan",
    "startSeconds": 13050,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 10
  },
  {
    "episode": 11,
    "title": "Stella",
    "startSeconds": 14500,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 11
  },
  {
    "episode": 12,
    "title": "Penguin Park",
    "startSeconds": 15950,
    "canonicalId": "anilist:140960",
    "canonicalEpisode": 12
  },
  {
    "episode": 13,
    "title": "Project Apple",
    "startSeconds": 17400,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 1
  },
  {
    "episode": 14,
    "title": "Disarm the Time Bomb",
    "startSeconds": 18850,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 2
  },
  {
    "episode": 15,
    "title": "A New Family Member",
    "startSeconds": 20300,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 3
  },
  {
    "episode": 16,
    "title": "Yor's Kitchen / The Informant's Great Romance Plan",
    "startSeconds": 21750,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 4
  },
  {
    "episode": 17,
    "title": "Carry Out the Griffin Plan / Fullmetal Lady / Omelet Rice",
    "startSeconds": 23200,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 5
  },
  {
    "episode": 18,
    "title": "Uncle the Private Tutor / Daybreak",
    "startSeconds": 24650,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 6
  },
  {
    "episode": 19,
    "title": "A Revenge Plot Against Desmond / Mama Becomes the Wind",
    "startSeconds": 26100,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 7
  },
  {
    "episode": 20,
    "title": "Investigate the General Hospital / Decipher the Perplexing Code",
    "startSeconds": 27550,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 8
  },
  {
    "episode": 21,
    "title": "Nightfall / First Fit of Jealousy",
    "startSeconds": 29000,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 9
  },
  {
    "episode": 22,
    "title": "Underground Tennis Tournament: The Campbelldon",
    "startSeconds": 30450,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 10
  },
  {
    "episode": 23,
    "title": "The Unwavering Path",
    "startSeconds": 31900,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 11
  },
  {
    "episode": 24,
    "title": "The Role of a Mother and Wife / Shopping with Friends",
    "startSeconds": 33350,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 12
  },
  {
    "episode": 25,
    "title": "First Contact",
    "startSeconds": 34800,
    "canonicalId": "anilist:142838",
    "canonicalEpisode": 13
  }
];
function resolveEpisode(episode){
 var number=Number(episode);
 var chapter=chapters.find(function(item){return item.episode===number;});
 if(!chapter)return null;
 return {
  id:'muse-spy-family-s1-e'+chapter.episode,
  playerType:'youtube-embed',
  identity:{canonicalId:chapter.canonicalId,title:'SPY×FAMILY',scope:'episode',season:1,episode:chapter.canonicalEpisode},
  audio:{mode:'hi',language:'hi',evidenceState:'catalogue-declared'},
  availability:{state:'unknown'},
  external:{platform:'youtube',videoId:VIDEO_ID},
  startSeconds:chapter.startSeconds,
  chapter:{episode:chapter.episode,title:chapter.title,startSeconds:chapter.startSeconds},
  provider:{publisher:'Muse India',sourceUrl:SOURCE_URL,sourceScope:'season-compilation',checkedAt:'2027-01-02'}
 };
}
return {id:'muse-india-spy-family-s1-hi',publisher:'Muse India',title:'SPY×FAMILY Season 1',videoId:VIDEO_ID,sourceUrl:SOURCE_URL,scope:'season-compilation',language:'hi',evidenceState:'catalogue-declared',chapters:chapters.map(function(item){return Object.assign({},item);}),resolveEpisode:resolveEpisode};
});