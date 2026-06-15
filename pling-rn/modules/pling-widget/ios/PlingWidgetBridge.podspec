Pod::Spec.new do |s|
  s.name           = 'PlingWidgetBridge'
  s.version        = '1.0.0'
  s.summary        = 'App Group bridge for the Pling home-screen widget'
  s.description    = 'Writes presence into the shared App Group container and reloads widget timelines.'
  s.author         = 'Pling'
  s.homepage       = 'https://pling.social'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  # ActivityKit (Live Activities) is iOS 16.1+; weak-link so the app still launches on older iOS —
  # every ActivityKit call in PlingWidgetModule is #available(iOS 16.2)-guarded.
  s.weak_frameworks = 'ActivityKit'

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
