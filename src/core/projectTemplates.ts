export interface ProjectTemplate {
  id: string;
  title: string;
  description: string;
  language: string;
  files: Record<string, string>;
}

export const PROJECT_LANGUAGES: readonly string[] = [
  'Other',
  'Kotlin',
  'Java',
  'Python',
  'HTML/CSS/JavaScript',
];

export const BUILT_IN_PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
  {
    id: 'empty',
    title: 'Empty Project',
    description: 'Start with an empty workspace.',
    language: 'Other',
    files: {},
  },
  {
    id: 'android',
    title: 'Android Project',
    description: 'A Compose Android application skeleton.',
    language: 'Kotlin',
    files: {
      'settings.gradle.kts': `pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }
dependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }
rootProject.name = "AndroidProject"
include(":app")
`,
      'build.gradle.kts': `plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`,
      'app/build.gradle.kts': `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.example.androidproject"
    compileSdk = 35
    defaultConfig { applicationId = "com.example.androidproject"; minSdk = 23; targetSdk = 35 }
    buildFeatures { compose = true }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.material3:material3")
}
`,
      'app/src/main/AndroidManifest.xml': `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:theme="@android:style/Theme.Material.Light.NoActionBar" android:label="Android Project">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter>
        </activity>
    </application>
</manifest>
`,
      'app/src/main/java/com/example/androidproject/MainActivity.kt': `package com.example.androidproject

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { Text("Hello, Android!") } }
    }
}
`,
    },
  },
  {
    id: 'kotlin',
    title: 'Kotlin Project',
    description: 'A runnable Kotlin/JVM source layout.',
    language: 'Kotlin',
    files: {
      'settings.gradle.kts': `rootProject.name = "KotlinProject"\n`,
      'build.gradle.kts': `plugins {
    kotlin("jvm") version "2.0.21"
}

repositories { mavenCentral() }
`,
      'src/main/kotlin/Main.kt': `fun main() {
    println("Hello from Kotlin")
}
`,
    },
  },
  {
    id: 'java',
    title: 'Java Project',
    description: 'A runnable Java source layout.',
    language: 'Java',
    files: {
      'settings.gradle.kts': `rootProject.name = "JavaProject"\n`,
      'build.gradle.kts': `plugins {
    java
}

java { toolchain { languageVersion.set(JavaLanguageVersion.of(17)) } }
`,
      'src/main/java/Main.java': `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Java");
    }
}
`,
    },
  },
  {
    id: 'python',
    title: 'Python Project',
    description: 'A small Python application with project metadata.',
    language: 'Python',
    files: {
      'pyproject.toml': `[project]
name = "python-project"
version = "0.1.0"
requires-python = ">=3.9"
`,
      'main.py': `def main():
    print("Hello from Python")


if __name__ == "__main__":
    main()
`,
    },
  },
  {
    id: 'web',
    title: 'Web Project',
    description: 'A static HTML, CSS, and JavaScript application.',
    language: 'HTML/CSS/JavaScript',
    files: {
      'index.html': `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Web Project</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <main><h1>Hello, Web</h1><p id="status">Your project is ready.</p></main>
  <script src="app.js"></script>
</body>
</html>
`,
      'styles.css': `body { font-family: system-ui, sans-serif; margin: 2rem; }
main { max-width: 48rem; margin: 10vh auto; }
`,
      'app.js': `document.querySelector("#status").textContent = "JavaScript is running.";
console.log("Web project loaded successfully.");
`,
    },
  },
];

const TEMPLATE_ID_PATTERN = /^[a-z][a-z0-9-]{0,39}$/;

export class ProjectTemplateRegistry {
  private builtInTemplates = new Map<string, ProjectTemplate>();
  private remoteTemplates = new Map<string, ProjectTemplate>();

  constructor(initialTemplates: readonly ProjectTemplate[] = BUILT_IN_PROJECT_TEMPLATES) {
    for (const template of initialTemplates) {
      if (!TEMPLATE_ID_PATTERN.test(template.id) || !template.title.trim()) {
        throw new Error(`Invalid project template: ${template.id}`);
      }
      if (this.builtInTemplates.has(template.id)) {
        throw new Error(`A project template with id '${template.id}' is already registered.`);
      }
      this.builtInTemplates.set(template.id, template);
    }
  }

  all(): ProjectTemplate[] {
    return [...this.builtInTemplates.values(), ...this.remoteTemplates.values()];
  }

  find(id: string): ProjectTemplate | undefined {
    return this.remoteTemplates.get(id) ?? this.builtInTemplates.get(id);
  }

  replaceRemoteTemplates(templates: ProjectTemplate[]): void {
    const seen = new Set<string>();
    for (const template of templates) {
      if (!template.id.startsWith('remote-') || !TEMPLATE_ID_PATTERN.test(template.id)) {
        throw new Error('Remote project templates must use the remote- identifier prefix.');
      }
      if (seen.has(template.id)) {
        throw new Error('Remote project template identifiers must be unique.');
      }
      seen.add(template.id);
    }
    this.remoteTemplates.clear();
    for (const template of templates) {
      this.remoteTemplates.set(template.id, template);
    }
  }
}
