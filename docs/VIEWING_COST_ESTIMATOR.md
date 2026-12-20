# Viewing cost estimator

The calculator includes a room schedule, photo review, measured flooring quantities and links to the existing refurbishment and True MAO calculations.

## Viewing workflow

1. Open Viewing cost estimator and name the room.
2. Take or select a photo. Enter the viewing access token and select Analyse photo to send the compressed JPEG to OpenAI. Review every suggestion and amend the work selections.
3. Enter the floor area, calculate a rectangular area from length and width, or import a Brik Room Scan JSON file. Supported Android browsers can measure individual distances using WebXR. Browser support and device tracking vary.
4. Add the room and repeat. Enter a separate allowance for work outside the built-in templates. Select whole-property works where required.
5. Apply the reviewed schedule. The existing calculator recalculates refurbishment costs, profit and True MAO. Save the deal to retain the schedule and generated results in the engine snapshot.

Photos remain in browser memory and are sent to the vision provider only when Analyse photo is selected. They are not saved by this feature. Scan imports and room notes are included in the saved engine snapshot after applying and saving the deal. Review privacy and provider retention settings before using real property images.

## Photo analysis configuration

Set these server-side variables in a controlled preview environment.

- OPENAI_API_KEY: OpenAI API project key with access to a vision model.
- BRIK_VIEWING_ACCESS_TOKEN: a long random access token for the viewing endpoint. Distribute it securely to authorised operators. It is held in page memory and is never placed in a URL.
- BRIK_VISION_MODEL: optional model override. Defaults to gpt-4.1-mini.

The endpoint fails closed without both required variables, limits image size and uses a best-effort per-instance request limit. For a multi-user production deployment, integrate the endpoint with the application's authenticated user session and a shared rate limit and spending controls. No production configuration is changed by this feature.

## LiDAR companion

The iOS companion in ios/BrikRoomScan uses Apple RoomPlan on supported LiDAR-enabled iPhones and iPads. Build it on macOS with Xcode and XcodeGen.

1. In ios/BrikRoomScan run xcodegen generate.
2. Open BrikRoomScan.xcodeproj in Xcode, choose a signing team and install on a supported device.
3. Scan a room, export its JSON measurements, and import the file into the viewing panel. A separate USDZ model can be shared from the companion.
4. Verify the estimated floor area before adding the room. The companion sums rectangular floor bounds, so irregular rooms and overlapping surfaces can need manual correction.

The companion requires a physical supported device for scanning. The web app does not directly access Apple LiDAR. Android WebXR measures two points at a time on compatible browsers over HTTPS. Manual measurements remain available on all devices.

## Cost assumptions

Kitchen and bathroom replacements use the existing standard templates. Decoration uses a standard room allowance. Flooring uses a laminate material rate and carpenter labour per square metre. Additional works are operator-entered inclusive allowances. Whole-property rewire, boiler and roof costs use the existing templates. All costs are indicative UK library estimates and require local trade quotes. Hidden defects, structural safety and dimensions cannot be established from a photo. The feature does not generate before-and-after renderings.

## Verification

Run npm test, npm run lint and npm run build. Test the vision request with a configured preview key and a permitted sample image. Test AR on a supported Android browser and RoomPlan on a physical LiDAR device before release.
