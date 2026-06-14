# RUN APP (no expo go)
npx expo run

# RECOMPILE NATIVE
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx expo run:ios

# COMPILE IPA
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx eas build --platform ios --profile production --local

# CHANGE NATIVE DEPS/CONFIG
npx expo prebuild -p ios
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 pod install --project-directory=ios
LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 npx expo run:ios
