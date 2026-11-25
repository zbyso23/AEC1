CXX ?= g++
CXXFLAGS ?= -std=c++20 -O3 -pthread
union: union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) union.cpp -o union
clean:
	rm -f union time_machine celeron
time_machine: time_machine.cpp union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) time_machine.cpp -o time_machine

celeron: celeron.cpp time_machine.cpp union.cpp r6.cpp ecs.cpp auto.cpp micro.hpp aec_byte.hpp ecs6.h lecture.cpp sherlock.cpp
	$(CXX) $(CXXFLAGS) celeron.cpp -o celeron
