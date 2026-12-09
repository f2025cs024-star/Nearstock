CXX ?= g++
CXXFLAGS ?= -O2 -std=c++17 -Wall -Wextra -Wpedantic
WINDOWS_CXX ?= x86_64-w64-mingw32-g++
PORT ?= 3000
HOST ?= 127.0.0.1
DATA ?= data/lahore
STATE ?= $(DATA)/state.csv

DATA_FILES := data/nodes.csv data/roads.csv data/seed.csv data/lahore/area.csv data/lahore/nodes.csv data/lahore/roads.csv data/lahore/seed.csv data/lahore/localities.csv data/lahore/connectors.csv data/lahore/catalog.csv
ARCHIVE_FILES := Makefile README.md .gitignore $(DATA_FILES) $(wildcard src/* tools/*.py tests/*.py third_party/* web/*.js web/*.css web/*.html web/*.png web/*.woff2)
CPP_FILES := src/main.cpp src/nearstock.cpp
CPP_HEADERS := src/nearstock.hpp third_party/httplib.h third_party/json.hpp

.PHONY: all run source windows test clean
all: build/nearstock

build/nearstock: $(CPP_FILES) $(CPP_HEADERS)
	mkdir -p build
	$(CXX) $(CXXFLAGS) -pthread $(CPP_FILES) -o $@

build/NearStock.exe: $(CPP_FILES) $(CPP_HEADERS) Makefile
	mkdir -p build
	$(WINDOWS_CXX) $(CXXFLAGS) -D_WIN32_WINNT=0x0A00 -pthread -static -s $(CPP_FILES) -o $@ -lws2_32 -lshell32

run: build/nearstock source
	./build/nearstock $(HOST) $(PORT) "$(STATE)" "$(DATA)"

source: web/NearStock.zip

windows: web/NearStock-Windows-x64.zip

web/NearStock-Windows-x64.zip: build/NearStock.exe web/NearStock.zip $(ARCHIVE_FILES)
	rm -f $@.tmp
	zip -q $@.tmp $(ARCHIVE_FILES) web/NearStock.zip
	zip -jq $@.tmp build/NearStock.exe
	mv $@.tmp $@

web/NearStock.zip: $(ARCHIVE_FILES)
	rm -f $@.tmp
	zip -q $@.tmp $(ARCHIVE_FILES)
	mv $@.tmp $@

test: build/nearstock
	python3 tests/api_test.py

clean:
	rm -rf build
