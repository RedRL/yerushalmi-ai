# בדיקת מסלול הפנייה

הבדיקות המקומיות הסתיימו עם 57 בדיקות שרת ו־33 בדיקות לקוח שעברו. בניות השרת והלקוח עברו. חבילת הפתיחה של Angular בגודל 573.40 kB חורגת מסף האזהרה של 500 kB.

בדיקות הדפדפן כיסו את הטופס הציבורי בעברית ובאנגלית ברוחב 390, 768 ו־1366 פיקסלים. מסד הבדיקה היה PGlite בזיכרון. שירותי האימות, הדואר והאחסון נבדקו עם תחליפים מקומיים. אין אימות מלא של ספקים אמיתיים, עומס וכניסה חוצת מכשירים.

הפקודות הבאות מציגות את מצב העבודה בזמן הבדיקה. Git אינו כולל קבצים חדשים שאינם במעקב בסיכום השורות. הם מפורטים בסוף.

~~~text
git branch --show-current
feature/lead-first-flow

git status --short
 M ANALYTICS.md
 M README.md
 M client/src/app/app.routes.ts
 M client/src/app/core/analytics/analytics-catalog.ts
 M client/src/app/core/analytics/analytics-sanitize.ts
 M client/src/app/core/analytics/analytics.service.ts
 M client/src/app/core/config/packages.config.ts
 M client/src/app/core/config/pricing.config.ts
 D client/src/app/core/config/upload-requirements.config.ts
 M client/src/app/core/config/wedding-packages.config.ts
 M client/src/app/core/i18n/messages.ts
 D client/src/app/core/services/inquiry-api.service.ts
 D client/src/app/core/services/upload-api.service.ts
 D client/src/app/features/configurator/components/configurator-progress/configurator-progress.component.html
 D client/src/app/features/configurator/components/configurator-progress/configurator-progress.component.scss
 D client/src/app/features/configurator/components/configurator-progress/configurator-progress.component.ts
 D client/src/app/features/configurator/components/length-choice/length-choice.component.html
 D client/src/app/features/configurator/components/length-choice/length-choice.component.scss
 D client/src/app/features/configurator/components/length-choice/length-choice.component.ts
 D client/src/app/features/configurator/components/length-slider/length-slider.component.html
 D client/src/app/features/configurator/components/length-slider/length-slider.component.scss
 D client/src/app/features/configurator/components/length-slider/length-slider.component.ts
 D client/src/app/features/configurator/components/steps/addons-step/addons-step.component.html
 D client/src/app/features/configurator/components/steps/addons-step/addons-step.component.scss
 D client/src/app/features/configurator/components/steps/addons-step/addons-step.component.ts
 D client/src/app/features/configurator/components/steps/contact-step/contact-step.component.html
 D client/src/app/features/configurator/components/steps/contact-step/contact-step.component.scss
 D client/src/app/features/configurator/components/steps/contact-step/contact-step.component.ts
 D client/src/app/features/configurator/components/steps/optional-details-step/optional-details-step.component.html
 D client/src/app/features/configurator/components/steps/optional-details-step/optional-details-step.component.scss
 D client/src/app/features/configurator/components/steps/optional-details-step/optional-details-step.component.ts
 D client/src/app/features/configurator/components/steps/product-step/product-step.component.html
 D client/src/app/features/configurator/components/steps/product-step/product-step.component.scss
 D client/src/app/features/configurator/components/steps/product-step/product-step.component.ts
 D client/src/app/features/configurator/components/steps/project-details-step/project-details-step.component.html
 D client/src/app/features/configurator/components/steps/project-details-step/project-details-step.component.scss
 D client/src/app/features/configurator/components/steps/project-details-step/project-details-step.component.ts
 D client/src/app/features/configurator/components/steps/song-step/song-step.component.html
 D client/src/app/features/configurator/components/steps/song-step/song-step.component.scss
 D client/src/app/features/configurator/components/steps/song-step/song-step.component.ts
 D client/src/app/features/configurator/components/steps/summary-step/summary-step.component.html
 D client/src/app/features/configurator/components/steps/summary-step/summary-step.component.scss
 D client/src/app/features/configurator/components/steps/summary-step/summary-step.component.ts
 D client/src/app/features/configurator/components/steps/upload-step/upload-step.component.html
 D client/src/app/features/configurator/components/steps/upload-step/upload-step.component.scss
 D client/src/app/features/configurator/components/steps/upload-step/upload-step.component.ts
 D client/src/app/features/configurator/components/steps/video-step/video-step.component.html
 D client/src/app/features/configurator/components/steps/video-step/video-step.component.scss
 D client/src/app/features/configurator/components/steps/video-step/video-step.component.ts
 D client/src/app/features/configurator/components/wizard-screen/wizard-screen.component.html
 D client/src/app/features/configurator/components/wizard-screen/wizard-screen.component.scss
 D client/src/app/features/configurator/components/wizard-screen/wizard-screen.component.ts
 D client/src/app/features/configurator/configurator.component.html
 D client/src/app/features/configurator/configurator.component.scss
 D client/src/app/features/configurator/configurator.component.ts
 M client/src/app/features/configurator/experience/style-preview-player.service.ts
 D client/src/app/features/configurator/state/configurator-store.service.ts
 D client/src/app/features/configurator/state/upload-organize.util.ts
 M client/src/app/features/home/components/pricing-section/pricing-section.component.html
 M client/src/app/features/home/components/pricing-section/pricing-section.component.scss
 M client/src/app/features/home/components/pricing-section/pricing-section.component.ts
 M client/src/app/features/home/home.component.ts
 M client/src/app/features/home/home.messages.ts
 M client/src/app/features/portfolio/data/portfolio-data.ts
 M client/src/app/features/privacy/privacy.content.ts
 M client/src/app/features/terms/terms.content.ts
 M client/src/app/features/weddings/components/weddings-pricing/weddings-pricing.component.html
 M client/src/app/features/weddings/components/weddings-pricing/weddings-pricing.component.scss
 M client/src/app/features/weddings/components/weddings-pricing/weddings-pricing.component.ts
 M client/src/app/features/weddings/weddings.component.ts
 M client/src/app/features/weddings/weddings.messages.ts
 D client/src/app/shared/components/file-upload/file-upload.component.html
 D client/src/app/shared/components/file-upload/file-upload.component.scss
 D client/src/app/shared/components/file-upload/file-upload.component.ts
 M client/src/app/shared/components/header/header.component.html
 M client/src/app/shared/components/header/header.component.ts
 D client/src/app/shared/utils/video-duration.util.ts
 M client/src/main.ts
 M client/tsconfig.json
 M server/.env.example
 M server/package-lock.json
 M server/package.json
 M server/src/app.ts
 D server/src/controllers/inquiries.controller.ts
 D server/src/controllers/uploads.controller.ts
 M server/src/index.ts
 M server/src/middleware/error-handler.ts
 M server/src/pricing/pricing.config.ts
 M server/src/routes/index.ts
 D server/src/routes/inquiries.routes.ts
 D server/src/routes/uploads.routes.ts
 M server/src/schemas/inquiry.schema.ts
 M server/src/schemas/upload.schema.ts
 D server/src/services/email-template.ts
 M server/src/services/email.service.ts
 D server/src/services/inquiry-confirmation-email-template.ts
 D server/src/services/inquiry.service.ts
 M server/src/upload/upload-requirements.ts
?? LEAD-FLOW.md
?? LEAD-REVIEW.md
?? client/src/app/features/journey/
?? server/migrations/
?? server/src/journey/

git diff --stat
 ANALYTICS.md                                       |    2 +
 README.md                                          |    2 +
 client/src/app/app.routes.ts                       |    4 +
 client/src/app/core/analytics/analytics-catalog.ts |   14 +
 .../src/app/core/analytics/analytics-sanitize.ts   |    8 +
 client/src/app/core/analytics/analytics.service.ts |    2 +-
 client/src/app/core/config/packages.config.ts      |    6 +-
 client/src/app/core/config/pricing.config.ts       |    4 +-
 .../app/core/config/upload-requirements.config.ts  |   66 -
 .../src/app/core/config/wedding-packages.config.ts |    6 +-
 client/src/app/core/i18n/messages.ts               |    8 +-
 .../src/app/core/services/inquiry-api.service.ts   |   15 -
 client/src/app/core/services/upload-api.service.ts |  118 -
 .../configurator-progress.component.html           |   35 -
 .../configurator-progress.component.scss           |  190 --
 .../configurator-progress.component.ts             |   35 -
 .../length-choice/length-choice.component.html     |   33 -
 .../length-choice/length-choice.component.scss     |   83 -
 .../length-choice/length-choice.component.ts       |   45 -
 .../length-slider/length-slider.component.html     |   39 -
 .../length-slider/length-slider.component.scss     |   88 -
 .../length-slider/length-slider.component.ts       |   66 -
 .../steps/addons-step/addons-step.component.html   |   19 -
 .../steps/addons-step/addons-step.component.scss   |   12 -
 .../steps/addons-step/addons-step.component.ts     |   36 -
 .../steps/contact-step/contact-step.component.html |  134 -
 .../steps/contact-step/contact-step.component.scss |  162 --
 .../steps/contact-step/contact-step.component.ts   |  117 -
 .../optional-details-step.component.html           |   78 -
 .../optional-details-step.component.scss           |   45 -
 .../optional-details-step.component.ts             |   32 -
 .../steps/product-step/product-step.component.html |   31 -
 .../steps/product-step/product-step.component.scss |   18 -
 .../steps/product-step/product-step.component.ts   |   65 -
 .../project-details-step.component.html            |  431 ----
 .../project-details-step.component.scss            |  402 ---
 .../project-details-step.component.ts              |  441 ----
 .../steps/song-step/song-step.component.html       |  201 --
 .../steps/song-step/song-step.component.scss       |   24 -
 .../steps/song-step/song-step.component.ts         |  223 --
 .../steps/summary-step/summary-step.component.html |  151 --
 .../steps/summary-step/summary-step.component.scss |  205 --
 .../steps/summary-step/summary-step.component.ts   |  241 --
 .../steps/upload-step/upload-step.component.html   |  278 ---
 .../steps/upload-step/upload-step.component.scss   |  478 ----
 .../steps/upload-step/upload-step.component.ts     |  309 ---
 .../steps/video-step/video-step.component.html     |  209 --
 .../steps/video-step/video-step.component.scss     |  114 -
 .../steps/video-step/video-step.component.ts       |  180 --
 .../wizard-screen/wizard-screen.component.html     |   37 -
 .../wizard-screen/wizard-screen.component.scss     |  129 -
 .../wizard-screen/wizard-screen.component.ts       |   27 -
 .../configurator/configurator.component.html       |  250 --
 .../configurator/configurator.component.scss       |  676 -----
 .../configurator/configurator.component.ts         |  584 -----
 .../experience/style-preview-player.service.ts     |   19 +
 .../state/configurator-store.service.ts            | 2634 --------------------
 .../configurator/state/upload-organize.util.ts     |   73 -
 .../pricing-section/pricing-section.component.html |    9 +
 .../pricing-section/pricing-section.component.scss |   28 +-
 .../pricing-section/pricing-section.component.ts   |   17 +-
 client/src/app/features/home/home.component.ts     |    6 +-
 client/src/app/features/home/home.messages.ts      |   32 +-
 .../app/features/portfolio/data/portfolio-data.ts  |   10 +-
 client/src/app/features/privacy/privacy.content.ts |   24 +-
 client/src/app/features/terms/terms.content.ts     |    8 +-
 .../weddings-pricing.component.html                |    9 +
 .../weddings-pricing.component.scss                |   27 +-
 .../weddings-pricing/weddings-pricing.component.ts |   17 +-
 .../app/features/weddings/weddings.component.ts    |    6 +-
 .../src/app/features/weddings/weddings.messages.ts |   38 +-
 .../file-upload/file-upload.component.html         |  225 --
 .../file-upload/file-upload.component.scss         |  569 -----
 .../file-upload/file-upload.component.ts           |  697 ------
 .../shared/components/header/header.component.html |    2 +
 .../shared/components/header/header.component.ts   |    1 +
 client/src/app/shared/utils/video-duration.util.ts |   41 -
 client/src/main.ts                                 |    1 +
 client/tsconfig.json                               |    1 +
 server/.env.example                                |    7 +
 server/package-lock.json                           |  756 +++++-
 server/package.json                                |    7 +
 server/src/app.ts                                  |    4 +-
 server/src/controllers/inquiries.controller.ts     |   14 -
 server/src/controllers/uploads.controller.ts       |   19 -
 server/src/index.ts                                |    2 +
 server/src/middleware/error-handler.ts             |   14 +-
 server/src/pricing/pricing.config.ts               |    2 +-
 server/src/routes/index.ts                         |    6 +-
 server/src/routes/inquiries.routes.ts              |   15 -
 server/src/routes/uploads.routes.ts                |   22 -
 server/src/schemas/inquiry.schema.ts               |   13 +-
 server/src/schemas/upload.schema.ts                |   28 -
 server/src/services/email-template.ts              |  355 ---
 server/src/services/email.service.ts               |  131 +-
 .../inquiry-confirmation-email-template.ts         |  167 --
 server/src/services/inquiry.service.ts             |  147 --
 server/src/upload/upload-requirements.ts           |   68 +-
 98 files changed, 1013 insertions(+), 12466 deletions(-)

git ls-files --others --exclude-standard
LEAD-FLOW.md
LEAD-REVIEW.md
client/src/app/features/journey/area.html
client/src/app/features/journey/area.ts
client/src/app/features/journey/common.ts
client/src/app/features/journey/inquiry.html
client/src/app/features/journey/inquiry.ts
client/src/app/features/journey/journey.scss
client/src/app/features/journey/journey.spec.ts
client/src/app/features/journey/photos.html
client/src/app/features/journey/photos.ts
client/src/app/features/journey/token.ts
server/migrations/001_projects.sql
server/src/journey/auth.test.ts
server/src/journey/auth.ts
server/src/journey/db.ts
server/src/journey/jobs.test.ts
server/src/journey/jobs.ts
server/src/journey/journey.test.ts
server/src/journey/model.ts
server/src/journey/quantities.json
server/src/journey/router.ts
server/src/journey/storage.ts
~~~
