Pod::Spec.new do |s|
  s.name           = 'QcMidi'
  s.version        = '1.0.0'
  s.summary        = 'CoreMIDI output for Quad Cortex'
  s.description    = 'CoreMIDI output for Quad Cortex'
  s.author         = 'J-Lab'
  s.homepage       = 'https://github.com/flashrifle/quadcortex-deck'
  s.license        = 'UNLICENSED'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CoreMIDI'
  s.source_files   = '**/*.swift'
end
