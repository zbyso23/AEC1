CXX ?= g++
FLAGS = -std=c++20 -O3 -pthread
DEPS = final.cpp r6.cpp ecs6.h aec_byte.hpp ecs.cpp auto.cpp micro.hpp lecture.cpp sherlock.cpp
all: final_portable final_native
final_portable: $(DEPS)
	$(CXX) $(FLAGS) final.cpp -o $@
final_native: $(DEPS)
	$(CXX) $(FLAGS) -march=native final.cpp -o $@
test: all
	./final_portable test
	./final_native test
bench: all
	python3 run.py final_portable
	python3 run.py final_native
