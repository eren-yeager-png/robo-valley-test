// Text-wrapping check (Part D): the long texts every check uses, in ONE place (tools/contribution-e2e/text-wrap.mjs puts them into the
// throw-away data and the forms; tests/text-wrap.test.ts renders them). Each one is within the app's own limits (public/cw/js/lists.js
// LIMITS: title 150, description 3000, remark 200, url 2048, file name 200), and each one has no place where a line may break on its own
// (no space, no hyphen; underscores and dots only), so only the wrapping rules can keep it inside its box.

/** One word of 95 letters: no space, no hyphen. */
export const LONG_WORD = "Supercalifragilisticexpialidocious" + "Robotics".repeat(6) + "Laboratory".repeat(1) + "Kit";

/** A photo's file name of 137 characters: underscores and digits, no space, no hyphen. */
export const LONG_FILE = "school_robot_club_line_follower_race_day_" + "final_photos_".repeat(5) + "2026_12_02_IMG_000123456789.jpg";

/** A link of 182 characters with no space and no hyphen. */
export const LONG_URL = "https://www.example.org/projects/school_robot_club/line_follower_race_day/2026/photos/final_results_and_certificates/"
  + "index.html?utm_source=robovalley&utm_campaign=text_wrapping_check";

/** An email address of 90 characters. */
export const LONG_EMAIL = "a.very.long.email.address.for.the.text.wrapping.check@" + "robovalley_school_domain.example.org";

/** A long name made of ordinary words: it must wrap at the spaces, never inside a word. */
export const LONG_NAME = "Venkata Satya Sai Lakshmi Narasimha Bhaskara Rama Krishna Prasad Reddy";

/** A title within the 150-character limit that holds the long word. */
export const LONG_TITLE = "Line follower " + LONG_WORD;

/** A description with every kind of long text. */
export const LONG_DESCRIPTION = `A robot club idea with a long word ${LONG_WORD}, a long link ${LONG_URL} and a long file name ${LONG_FILE}.`;

/** A link remark within the 200-character limit. */
export const LONG_REMARK = "Remark " + LONG_WORD;

/** Every long text, by name: a word of 20 or more letters may be broken; a shorter word never. */
export const LONG_TEXTS = { LONG_WORD, LONG_FILE, LONG_URL, LONG_EMAIL, LONG_NAME, LONG_TITLE, LONG_DESCRIPTION, LONG_REMARK };
