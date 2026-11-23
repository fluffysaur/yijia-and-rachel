# Changelog

## [0.4.0](https://github.com/fluffysaur/yijia-and-rachel/compare/v0.3.2...v0.4.0) (2026-11-23)


### Features

* **admin:** rework overview summary cards ([#23](https://github.com/fluffysaur/yijia-and-rachel/issues/23)) ([6faea55](https://github.com/fluffysaur/yijia-and-rachel/commit/6faea556240fb182673a7297a91eb2c50bffe021))

## [0.3.2](https://github.com/fluffysaur/yijia-and-rachel/compare/v0.3.1...v0.3.2) (2026-11-23)


### Bug Fixes

* **admin:** pull Notion RSVP replies into the site on sync ([#21](https://github.com/fluffysaur/yijia-and-rachel/issues/21)) ([862212f](https://github.com/fluffysaur/yijia-and-rachel/commit/862212f164592ec9d6bc6bef189c6223a82ca630))

## [0.3.1](https://github.com/fluffysaur/yijia-and-rachel/compare/v0.3.0...v0.3.1) (2026-11-23)


### Bug Fixes

* **admin:** default attending flags on Notion sync guest inserts ([#20](https://github.com/fluffysaur/yijia-and-rachel/issues/20)) ([13ba64e](https://github.com/fluffysaur/yijia-and-rachel/commit/13ba64eae58a536ff1a92daf822f67e54c4457cb))
* **admin:** page past Supabase's 1,000-row cap, batch Notion sync, paginate admin tables ([#18](https://github.com/fluffysaur/yijia-and-rachel/issues/18)) ([783961f](https://github.com/fluffysaur/yijia-and-rachel/commit/783961f4dc1851047a3c71a3e61e508adf2eaddb)), closes [#17](https://github.com/fluffysaur/yijia-and-rachel/issues/17)

## [0.3.0](https://github.com/fluffysaur/yijia-and-rachel/compare/v0.2.0...v0.3.0) (2026-11-23)


### Features

* **auth:** persist login across tabs and restarts with role-based session length ([#11](https://github.com/fluffysaur/yijia-and-rachel/issues/11)) ([c2b4f41](https://github.com/fluffysaur/yijia-and-rachel/commit/c2b4f41dce7338a923faf751fd394a4ac9564681))


### Bug Fixes

* **auth:** lock down guest RSVP data behind signed sessions ([#13](https://github.com/fluffysaur/yijia-and-rachel/issues/13)) ([801da9d](https://github.com/fluffysaur/yijia-and-rachel/commit/801da9d9b10dc60e0f3818e1a3761e0de18c095b))
* **check-in:** strip admin-only fields from guest check-in response ([#16](https://github.com/fluffysaur/yijia-and-rachel/issues/16)) ([deeda02](https://github.com/fluffysaur/yijia-and-rachel/commit/deeda022e9af8a621d0d1489f4cdee44a638d253))

## [0.2.0](https://github.com/fluffysaur/yijia-and-rachel/compare/v0.1.0...v0.2.0) (2026-11-23)


### Features

* **admin:** sync invite list from Notion with preview and locks ([#6](https://github.com/fluffysaur/yijia-and-rachel/issues/6)) ([6bebf9a](https://github.com/fluffysaur/yijia-and-rachel/commit/6bebf9a45c9f23cde7af43d829d6b653ff10428b))
* **check-in:** show and edit Notion table assignment at dinner check-in ([#10](https://github.com/fluffysaur/yijia-and-rachel/issues/10)) ([b163d38](https://github.com/fluffysaur/yijia-and-rachel/commit/b163d38102532cf23765102c41650fbfc8a59364))
* **rsvp:** write RSVPs and sent status back to Notion ([#8](https://github.com/fluffysaur/yijia-and-rachel/issues/8)) ([48c2844](https://github.com/fluffysaur/yijia-and-rachel/commit/48c2844e94140f3aad9d47ef421cc0e8cb9a438c)), closes [#4](https://github.com/fluffysaur/yijia-and-rachel/issues/4)
