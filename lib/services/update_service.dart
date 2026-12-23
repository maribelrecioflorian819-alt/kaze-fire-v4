import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';

class AppUpdateInfo {
  final String latestVersion;
  final String currentVersion;
  final bool isOutdated;
  final bool isMandatory;
  final String downloadUrl;
  final String releaseNotes;

  const AppUpdateInfo({
    required this.latestVersion,
    required this.currentVersion,
    required this.isOutdated,
    required this.isMandatory,
    required this.downloadUrl,
    required this.releaseNotes,
  });
}

class UpdateService {
  static const String currentVersion = '6.0.0';
  static const String githubRepo = 'maribelrecioflorian819-alt/kaze-fire-v4';

  /// Checks GitHub Releases API for a newer version of KAZE FIRE.
  static Future<AppUpdateInfo> checkForUpdates() async {
    try {
      final client = HttpClient()..connectionTimeout = const Duration(seconds: 6);
      final req = await client.getUrl(
        Uri.parse('https://api.github.com/repos/$githubRepo/releases/latest'),
      );
      req.headers.set('Accept', 'application/vnd.github+json');
      req.headers.set('User-Agent', 'KazeFire-App');
      final res = await req.close();
      if (res.statusCode == 200) {
        final body = await res.transform(utf8.decoder).join();
        final data = jsonDecode(body) as Map<String, dynamic>;
        final tag = (data['tag_name'] as String? ?? currentVersion).replaceFirst('v', '');
        final notes = data['body'] as String? ?? 'Nueva actualización disponible con mejoras y correcciones.';
        final assets = (data['assets'] as List<dynamic>? ?? []);
        String apkUrl = data['html_url'] as String? ?? 'https://github.com/$githubRepo/releases';
        for (final a in assets) {
          final name = (a['name'] as String? ?? '').toLowerCase();
          if (name.endsWith('.apk')) {
            apkUrl = a['browser_download_url'] as String? ?? apkUrl;
            break;
          }
        }
        final outdated = _isNewerVersion(tag, currentVersion);
        return AppUpdateInfo(
          latestVersion: tag,
          currentVersion: currentVersion,
          isOutdated: outdated,
          isMandatory: outdated,
          downloadUrl: apkUrl,
          releaseNotes: notes,
        );
      }
    } catch (_) {}

    return const AppUpdateInfo(
      latestVersion: currentVersion,
      currentVersion: currentVersion,
      isOutdated: false,
      isMandatory: false,
      downloadUrl: 'https://github.com/$githubRepo/releases',
      releaseNotes: 'Tienes la última versión instalada.',
    );
  }

  static bool _isNewerVersion(String latest, String current) {
    final lParts = latest.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final cParts = current.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    for (int i = 0; i < 3; i++) {
      final l = i < lParts.length ? lParts[i] : 0;
      final c = i < cParts.length ? cParts[i] : 0;
      if (l > c) return true;
      if (l < c) return false;
    }
    return false;
  }

  /// Shows a mandatory or informational update dialog.
  static Future<void> showUpdateDialog(BuildContext context, AppUpdateInfo info) async {
    if (!context.mounted) return;
    await showDialog(
      context: context,
      barrierDismissible: !info.isMandatory,
      builder: (ctx) => PopScope(
        canPop: !info.isMandatory,
        child: AlertDialog(
          backgroundColor: const Color(0xFF141824),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(
              color: info.isOutdated ? const Color(0xFFFF3B5C) : const Color(0xFF4ADE80),
              width: 1.5,
            ),
          ),
          title: Row(
            children: [
              Icon(
                info.isOutdated ? Icons.system_update_alt : Icons.verified,
                color: info.isOutdated ? const Color(0xFFFF3B5C) : const Color(0xFF4ADE80),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  info.isOutdated ? 'ACTUALIZACIÓN OBLIGATORIA' : 'JUEGO ACTUALIZADO',
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 15),
                ),
              ),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Versión actual: v${info.currentVersion}\nÚltima versión: v${info.latestVersion}',
                style: const TextStyle(color: Colors.white70, fontSize: 12.5),
              ),
              const SizedBox(height: 10),
              Text(
                info.releaseNotes,
                style: const TextStyle(color: Colors.white60, fontSize: 12),
              ),
              if (info.isOutdated) ...[
                const SizedBox(height: 10),
                const Text(
                  'Debes instalar la última versión para continuar jugando en línea.',
                  style: TextStyle(color: Color(0xFFFFB703), fontSize: 11.5, fontWeight: FontWeight.w700),
                ),
              ],
            ],
          ),
          actions: [
            if (!info.isMandatory)
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Cerrar', style: TextStyle(color: Colors.white70)),
              ),
            if (info.isOutdated)
              ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFFF3B5C),
                  foregroundColor: Colors.white,
                ),
                onPressed: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text('Descargando actualización v${info.latestVersion}: ${info.downloadUrl}'),
                    ),
                  );
                },
                icon: const Icon(Icons.download, size: 18),
                label: const Text('INSTALAR AHORA', style: TextStyle(fontWeight: FontWeight.w900)),
              ),
          ],
        ),
      ),
    );
  }
}
