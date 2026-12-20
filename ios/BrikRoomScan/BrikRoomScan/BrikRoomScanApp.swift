import SwiftUI
import RoomPlan
import UniformTypeIdentifiers

struct ScanExport: Codable {
    let version: Int
    let areaSqm: Double
    let floorCount: Int
    let wallCount: Int
    let method: String
}

struct ScanDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data = Data()) { self.data = data }
    init(configuration: ReadConfiguration) throws {
        data = configuration.file.regularFileContents ?? Data()
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

@main
struct BrikRoomScanApp: App {
    var body: some Scene {
        WindowGroup { ScanHome() }
    }
}

struct ScanHome: View {
    @State private var scanning = false
    @State private var document = ScanDocument()
    @State private var exporting = false
    @State private var area: Double?
    @State private var modelURL: URL?
    @State private var message = ""

    var body: some View {
        NavigationStack {
            Form {
                Section("Room scan") {
                    if RoomCaptureSession.isSupported {
                        Button("Scan a room") { scanning = true }
                    } else {
                        Text("A LiDAR-enabled iPhone or iPad is required.")
                    }
                    Text("Walk slowly around the room, then stop the scan. Check the estimated area before using it.")
                }
                if let area {
                    Section("Scan results") {
                        Text(String(format: "Estimated floor area %.2f m²", area))
                        Button("Export measurements for Brik") { exporting = true }
                        if let modelURL {
                            ShareLink(item: modelURL) { Text("Share 3D room model") }
                        }
                    }
                }
                if !message.isEmpty { Text(message) }
            }
            .navigationTitle("Brik Room Scan")
            .sheet(isPresented: $scanning) {
                ScanScreen { result in
                    scanning = false
                    switch result {
                    case .success(let room):
                        let areas = room.floors.compactMap { floor -> Double? in
                            let sides = [Double(floor.dimensions.x), Double(floor.dimensions.y), Double(floor.dimensions.z)]
                                .filter { $0.isFinite && $0 > 0 }.sorted(by: >)
                            guard sides.count >= 2 else { return nil }
                            return sides[0] * sides[1]
                        }
                        let total = areas.reduce(0, +)
                        guard total > 0 && total <= 1000 else {
                            message = "No usable floor area was detected. Please scan again."
                            return
                        }
                        area = total
                        let export = ScanExport(version: 1, areaSqm: (total * 100).rounded() / 100,
                            floorCount: areas.count, wallCount: room.walls.count,
                            method: "roomplan-floor-bounds")
                        let encoder = JSONEncoder()
                        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
                        do {
                            document = ScanDocument(data: try encoder.encode(export))
                            let url = FileManager.default.temporaryDirectory.appendingPathComponent("BrikRoom.usdz")
                            try? FileManager.default.removeItem(at: url)
                            do {
                                try room.export(to: url, exportOptions: .parametric)
                                modelURL = url
                            } catch { modelURL = nil }
                            message = "Area uses floor bounding dimensions. Verify irregular rooms and overlaps manually."
                        } catch {
                            message = "Unable to prepare the measurement export."
                        }
                    case .failure(let error):
                        message = error.localizedDescription
                    }
                }
            }
            .fileExporter(isPresented: $exporting, document: document, contentType: .json,
                defaultFilename: "BrikRoomScan") { result in
                if case .failure(let error) = result { message = error.localizedDescription }
            }
        }
    }
}

struct ScanScreen: View {
    let onResult: (Result<CapturedRoom, Error>) -> Void
    @State private var stop = false
    @State private var finished = false

    var body: some View {
        ZStack(alignment: .bottom) {
            CaptureView(stop: $stop) { result in
                guard !finished else { return }
                finished = true
                onResult(result)
            }.ignoresSafeArea()
            VStack {
                Text(stop ? "Processing scan…" : "Move slowly and capture the floor and walls.")
                    .padding(10).background(.regularMaterial).clipShape(RoundedRectangle(cornerRadius: 12))
                Button("Finish scan") { stop = true }
                    .buttonStyle(.borderedProminent).disabled(stop)
            }.padding(24)
        }
    }
}

struct CaptureView: UIViewRepresentable {
    @Binding var stop: Bool
    let onResult: (Result<CapturedRoom, Error>) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onResult: onResult) }
    func makeUIView(context: Context) -> RoomCaptureView {
        let view = RoomCaptureView(frame: .zero)
        view.delegate = context.coordinator
        view.captureSession.run(configuration: RoomCaptureSession.Configuration())
        return view
    }
    func updateUIView(_ view: RoomCaptureView, context: Context) {
        if stop && !context.coordinator.stopped {
            context.coordinator.stopped = true
            view.captureSession.stop()
        }
    }
    static func dismantleUIView(_ view: RoomCaptureView, coordinator: Coordinator) {
        if !coordinator.stopped { view.captureSession.stop() }
        view.delegate = nil
    }
    final class Coordinator: NSObject, RoomCaptureViewDelegate {
        let onResult: (Result<CapturedRoom, Error>) -> Void
        var stopped = false
        init(onResult: @escaping (Result<CapturedRoom, Error>) -> Void) { self.onResult = onResult }
        func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
            if let error {
                DispatchQueue.main.async { self.onResult(.failure(error)) }
                return false
            }
            return true
        }
        func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
            DispatchQueue.main.async {
                if let error { self.onResult(.failure(error)) }
                else { self.onResult(.success(processedResult)) }
            }
        }
    }
}
